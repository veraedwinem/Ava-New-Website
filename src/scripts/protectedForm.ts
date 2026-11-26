
  type Turnstile = {
    render: (element: HTMLElement, options: Record<string, unknown>) => string;
    reset: (id: string) => void;
    remove: (id: string) => void;
  };
  const observers = new Set<IntersectionObserver>();
  const widgetIds = new Map<HTMLFormElement, string>();
  const api = () => (window as Window & { turnstile?: Turnstile }).turnstile;
  let loading: Promise<void> | undefined;
  function loadTurnstile() {
    if (api()) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      const timeout = window.setTimeout(() => { script.remove(); loading = undefined; reject(new Error('Timeout')); }, 15000);
      script.onload = () => { clearTimeout(timeout); resolve(); };
      script.onerror = () => { clearTimeout(timeout); script.remove(); loading = undefined; reject(new Error('Unavailable')); };
      document.head.append(script);
    });
    return loading;
  }
  function bindRegistration() {
    document.querySelectorAll<HTMLFormElement>('.protected-form').forEach(form => {
      if (form.dataset.bound) return;
      form.dataset.bound = 'true';
      const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
      const status = form.querySelector<HTMLElement>('.registration-status')!;
      const container = form.querySelector<HTMLElement>('.registration-turnstile');
      let token = '';
      let submitting = false;
      if (container) {
        const observer = new IntersectionObserver(entries => {
          if (!entries.some(entry => entry.isIntersecting)) return;
          observer.disconnect(); observers.delete(observer);
          loadTurnstile().then(() => {
        if (!form.isConnected) return;
        const id = api()!.render(container, {
          sitekey: container.dataset.sitekey, action: form.dataset.action, language: 'es', size: 'flexible',
          callback: (value: string) => { token = value; button.disabled = submitting; },
          'expired-callback': () => { token = ''; button.disabled = true; status.textContent = 'La verificación expiró. Completa la verificación nuevamente.'; },
          'error-callback': () => { token = ''; button.disabled = true; status.textContent = 'No pudimos verificar tu conexión. Recarga la página e intenta nuevamente.'; },
        });
        widgetIds.set(form, id);
      }).catch(() => { if (form.isConnected) status.textContent = 'No se pudo cargar la verificación de seguridad. Revisa tu conexión y recarga la página.'; });
        });
        observers.add(observer); observer.observe(container);
      }
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (submitting) return;
        if (!token) { status.textContent = 'Completa la verificación de seguridad.'; status.focus(); return; }
        const data = new FormData(form);
        data.set('cf-turnstile-response', token);
        submitting = true;
        button.disabled = true;
        button.textContent = 'Guardando…';
        status.textContent = '';
        try {
          const response = await fetch(form.dataset.endpoint!, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...Object.fromEntries(data), goals: data.getAll('goals'), consent: data.has('consent'), eventSlug: form.dataset.event }) });
          const result = await response.json();
          status.textContent = result.message;
          if (response.ok) { form.reset(); form.dispatchEvent(new CustomEvent('submission-success')); }
        } catch { status.textContent = 'No pudimos conectar. Revisa tu conexión e intenta nuevamente.'; }
        finally {
          submitting = false; token = ''; button.disabled = true; button.textContent = form.dataset.submitLabel ?? 'Enviar';
          const id = widgetIds.get(form);
          if (id !== undefined) api()?.reset(id);
          status.focus();
        }
      });
    });
  }
  bindRegistration();
  document.addEventListener('astro:page-load', bindRegistration);
  document.addEventListener('astro:before-swap', () => {
    observers.forEach(observer => observer.disconnect()); observers.clear();
    widgetIds.forEach(id => api()?.remove(id));
    widgetIds.clear();
  });
