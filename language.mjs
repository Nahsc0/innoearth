export const languages = {
  en: 'English', ha: 'Hausa', yo: 'Yorùbá', ig: 'Igbo', sw: 'Kiswahili',
  am: 'አማርኛ', om: 'Afaan Oromoo', so: 'Soomaali', ff: 'Fulfulde',
  kr: 'Kanuri', wo: 'Wolof', bm: 'Bamanankan', tw: 'Twi', zu: 'isiZulu',
  xh: 'isiXhosa', sn: 'ChiShona', rw: 'Ikinyarwanda', ln: 'Lingála',
  lg: 'Luganda', ti: 'ትግርኛ', ny: 'Chichewa'
};

export const languagePreference = 'innoearth-language';

export function connectLanguagePicker(select, onChange) {
  select.replaceChildren();
  for (const [code, name] of Object.entries(languages)) select.add(new Option(name, code));
  const saved = localStorage.getItem(languagePreference);
  select.value = Object.hasOwn(languages, saved) ? saved : 'en';
  select.addEventListener('change', () => {
    localStorage.setItem(languagePreference, select.value);
    onChange(select.value);
  });
  return select.value;
}
