import test from 'node:test';
import assert from 'node:assert/strict';
import { registrationOpen, validateRegistration, invitationLink } from '../src/lib/events.ts';
import { parseVideos, CHANNEL_ID, embedUrl } from '../src/lib/youtube.ts';
import { formatDate } from '../src/utils/dateUtils.js';

test('registration stays open through the last calendar day in Mexico', () => {
  const event = { date: new Date('2026-11-25'), endDate: new Date('2026-11-26') };
  assert.equal(registrationOpen(event, new Date('2026-11-27T05:59:00Z')), true);
  assert.equal(registrationOpen(event, new Date('2026-11-27T06:00:00Z')), false);
  assert.equal(formatDate(new Date('2026-04-15')), '15 de abril del 2026');
});
test('registration normalizes contacts and rejects missing consent or invalid phones', () => {
  const input = { name: ' Persona Prueba ', email: 'PRUEBA@example.com', church: 'Iglesia de prueba', phone: '+52 (443) 123-4567', consent: true };
  assert.equal(validateRegistration(input).phone, '+524431234567');
  assert.equal(validateRegistration(input).email, 'prueba@example.com');
  for (const phone of ['4431234567', '+00012345678', '+52abc1234567', '+1234567890123456']) assert.throws(() => validateRegistration({ ...input, phone }));
  assert.throws(() => validateRegistration({ ...input, consent: false }));
  assert.throws(() => validateRegistration({ ...input, name: 'a'.repeat(121) }));
});
test('WhatsApp encodes personalized text and normalizes recipient', () => {
  const url = new URL(invitationLink({ name: 'María & José', phone: '+524431234567' }, { title: 'Formación pastoral', date: '25 de noviembre', time: '9:00', location: 'Morelia', slug: 'formacion' }));
  assert.equal(url.hostname, 'wa.me');
  assert.equal(url.pathname, '/524431234567');
  assert.match(url.searchParams.get('text'), /Hola María & José/);
  assert.match(url.searchParams.get('text'), /https:\/\/alianzava.com\/events\/formacion/);
});
test('YouTube selects publication date rather than playlist order or updated date', () => {
  const entry = (id, date, channel = CHANNEL_ID) => `<entry><yt:videoId>${id}</yt:videoId><yt:channelId>${channel}</yt:channelId><title>Masterclass</title><published>${date}</published><updated>2030-01-01</updated></entry>`;
  const videos = parseVideos(entry('aaaaaaaaaaa', '2025-01-01') + entry('bbbbbbbbbbb', '2026-01-01') + entry('ccccccccccc', '2027-01-01', 'other'));
  assert.deepEqual(videos.map(v => v.id), ['bbbbbbbbbbb', 'aaaaaaaaaaa']);
  assert.match(embedUrl(undefined, 'playlist'), /videoseries\?list=playlist$/);
  assert.deepEqual(parseVideos('unavailable'), []);
});
