// Content dates are calendar dates stored as midnight UTC, not event start instants.
export function registrationOpen(event: { date: Date; endDate?: Date }, now = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  return (event.endDate ?? event.date).toISOString().slice(0, 10) >= today;
}

export function validateRegistration(input: Record<string, unknown>) {
  const name = String(input.name ?? '').trim();
  const email = String(input.email ?? '').trim().toLowerCase();
  const church = String(input.church ?? '').trim();
  const rawPhone = String(input.phone ?? '').trim();
  const phone = rawPhone.replace(/[\s()-]/g, '');
  if (name.length < 2 || name.length > 120) throw new Error('Escribe tu nombre (2 a 120 caracteres).');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error('Escribe un correo válido.');
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) throw new Error('Escribe tu WhatsApp con código de país, por ejemplo +524431234567.');
  if (church.length < 2 || church.length > 160) throw new Error('Escribe el nombre de tu iglesia (2 a 160 caracteres).');
  if (input.consent !== true) throw new Error('Autoriza el contacto para este evento.');
  return { name, email, church, phone };
}

export function invitationLink(registration: { name: string; phone: string }, event: { title: string; date: string; time?: string; location: string; slug: string }) {
  const message = `Hola ${registration.name}, somos Alianza Vida Abundante. Gracias por registrarte. Te invitamos a ${event.title}, el ${event.date}${event.time ? ` a las ${event.time}` : ''}, en ${event.location}.\n\nConsulta los detalles: https://alianzava.com/events/${encodeURIComponent(event.slug)}\n\n¿Nos confirmas tu asistencia? ¡Será un gusto compartir este tiempo contigo!`;
  return `https://wa.me/${registration.phone.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
}
