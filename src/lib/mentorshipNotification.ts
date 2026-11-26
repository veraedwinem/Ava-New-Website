type Application = { id: string; name: string; email: string; phone: string; church: string };
type Config = { apiKey?: string; from?: string };
const recipient = 'coordinacion@alianzava.com';
const adminUrl = 'https://alianzava.com/admin/mentorias';
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));

export function notificationMessage(application: Application, from = 'Alianza Vida Abundante <notificaciones@alianzava.com>') {
  const rows = [['Nombre',application.name],['Correo',application.email],['WhatsApp',application.phone],['Iglesia',application.church || 'No indicada']];
  return {
    from, to: [recipient], reply_to: application.email,
    subject: 'Nueva solicitud de mentoría | AVA',
    text: `Se recibió una nueva solicitud de mentoría.\n\n${rows.map(([label,value])=>`${label}: ${value}`).join('\n')}\n\nRevisa la solicitud completa en el administrador:\n${adminUrl}\n\nReferencia: ${application.id}`,
    html: `<div style="font-family:Arial,sans-serif;color:#0f1f42;max-width:600px;margin:auto;padding:32px"><p style="font-size:13px;letter-spacing:2px">ALIANZA VIDA ABUNDANTE</p><h1 style="font-size:26px">Nueva solicitud de mentoría</h1><p>Una persona ha solicitado acompañamiento. Sus datos ya están guardados en el administrador.</p><table style="width:100%;border-collapse:collapse">${rows.map(([label,value])=>`<tr><th style="text-align:left;padding:12px 8px;border-bottom:1px solid #dce2ea">${label}</th><td style="padding:12px 8px;border-bottom:1px solid #dce2ea">${escapeHtml(value)}</td></tr>`).join('')}</table><p style="margin:28px 0"><a href="${adminUrl}" style="display:inline-block;padding:14px 20px;background:#0f1f42;color:white;text-decoration:none;border-radius:4px">Revisar solicitud</a></p><p>Inicia sesión con la cuenta administradora para consultar los objetivos y el contexto ministerial.</p><p style="font-size:12px;color:#526074">Referencia: ${escapeHtml(application.id)}</p></div>`,
  };
}

// Awaited by the endpoint: no fire-and-forget work in serverless functions.
export async function notifyMentorship(application: Application, config: Config, request = fetch): Promise<'sent' | 'unconfigured' | 'failed'> {
  if (!config.apiKey?.trim()) return 'unconfigured';
  const body = JSON.stringify(notificationMessage(application, config.from?.trim() || undefined));
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await request('https://api.resend.com/emails', {
        method:'POST',
        headers:{Authorization:`Bearer ${config.apiKey}`, 'Content-Type':'application/json', 'Idempotency-Key':`mentorship/${application.id}`},
        body, signal:AbortSignal.timeout(5000),
      });
      if (response.ok) {
        const data = await response.json();
        if (typeof data.id === 'string' && data.id.length > 0) return 'sent';
      } else if (response.status < 500 && response.status !== 429) return 'failed';
    } catch { /* Retry transient failures with the same idempotency key. */ }
  }
  return 'failed';
}
