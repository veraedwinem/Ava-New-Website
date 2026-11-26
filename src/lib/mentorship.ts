export const mentoringGoals = ['Rendición de cuentas', 'Estrategias de crecimiento de la iglesia', 'Desarrollo organizacional', 'Formación de equipos', 'Cultura de equipo', 'Finanzas y presupuestos', 'Crear cultura de generosidad', 'Crear sistemas para mi iglesia', 'Asesoría jurídica'];
export function validateMentorship(input: Record<string, unknown>) {
  const text = (key: string, max = 160, required = false) => {
    const value = typeof input[key] === 'string' ? input[key].trim() : '';
    if ((required && value.length < 2) || value.length > max) throw new Error(`Revisa el campo ${key}.`);
    return value;
  };
  const name = text('name',120,true), email = text('email',254,true).toLowerCase();
  const phone = text('phone',24,true).replace(/[\s()-]/g,'');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Escribe un correo válido.');
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) throw new Error('Incluye el código de país en tu WhatsApp, por ejemplo +524431234567.');
  const birthDate = text('birthDate',10,true);
  const parsedDate = new Date(birthDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0,10) !== birthDate || parsedDate > new Date() || birthDate < '1900-01-01') throw new Error('Revisa tu fecha de nacimiento.');
  const number = (key: string, min: number, max: number) => {
    if (input[key] === '' || input[key] == null) return null;
    const value = Number(input[key]);
    if (!Number.isInteger(value) || value < min || value > max) throw new Error(`Revisa el campo ${key}.`);
    return value;
  };
  const goals = input.goals ?? [];
  if (!Array.isArray(goals) || goals.some(g => !mentoringGoals.includes(g)) || goals.length > mentoringGoals.length) throw new Error('Revisa los objetivos de mentoría.');
  const modality = text('modality',20);
  if (!['Presencial','Virtual',''].includes(modality)) throw new Error('Selecciona una modalidad válida.');
  if (input.consent !== true) throw new Error('Autoriza el uso de tus datos para gestionar tu solicitud.');
  return { name, email, phone, birth_date: birthDate, church: text('church'), details: {
    foundationYear: number('foundationYear',1800,new Date().getFullYear()), street:text('street'), neighborhood:text('neighborhood'), city:text('city'), state:text('state'), postal:text('postal',20), country:text('country'), leadershipYear:number('leadershipYear',1900,new Date().getFullYear()), attendance:number('attendance',0,10000000), campuses:number('campuses',0,100000), teamHealth:number('teamHealth',1,5), finances:number('finances',1,5), goals:[...new Set(goals)], otherGoal:text('otherGoal',1000), modality,
  }};
}
