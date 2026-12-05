// Ad-test settings, shared by both games. Fill these in before the ads go live.
export default {
  // Meta Pixel ID from Events Manager (numbers only). Empty = no pixel.
  pixel: '',
  // Where the "notify me" email goes. Empty = the sheet just says "coming soon" with no form.
  // Formspree: 'https://formspree.io/f/xxxxxxx'   Google Form: 'https://docs.google.com/forms/d/e/<id>/formResponse'
  signup: '',
  // Name of the email field at that endpoint. Formspree: 'email'. Google Form: 'entry.<number>' of the email question.
  field: 'email',
  // Optional field for which game the signup came from (Google Form: 'entry.<number>'). Empty = not sent.
  gameField: 'game',
  // Print every event to the console (handy while testing).
  debug: /^(localhost|127\.0\.0\.1)$/.test(location.hostname),
};
