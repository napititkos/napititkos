// Visszajelzések és válaszok közös segédei.
export const FEEDBACK_MAX = 400;

// vezérlőkarakterek ki (a sortörés marad), a sorok végéről a szóközök, legfeljebb 2 üres sor
export function cleanFeedbackText(v) {
  return String(v ?? '')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F​-‏‪-‮⁦-⁩]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// A küldő megjelenő neve: a felhasználóneve (ha nincs, „Egy játékos”; az e-mail-cím sosem)
export function senderName(user) {
  const n = String(user?.name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return n || 'Egy játékos';
}
