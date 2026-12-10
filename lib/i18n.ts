export const languages = { en: "English", mr: "मराठी", hi: "हिन्दी" } as const;
export type Locale = keyof typeof languages;

export const messages = {
  en: { home: "Home", subjects: "Subjects", why: "Why Jai Hind", login: "Demo login", overview: "Overview", progress: "Progress", planner: "Study planner", tutor: "AI tutor", logout: "Exit demo", class: "Class" },
  mr: { home: "मुख्यपृष्ठ", subjects: "विषय", why: "जय हिंद का?", login: "डेमो लॉगिन", overview: "आढावा", progress: "प्रगती", planner: "अभ्यास नियोजक", tutor: "एआय शिक्षक", logout: "डेमोमधून बाहेर पडा", class: "इयत्ता" },
  hi: { home: "मुखपृष्ठ", subjects: "विषय", why: "जय हिंद क्यों?", login: "डेमो लॉगिन", overview: "अवलोकन", progress: "प्रगति", planner: "अध्ययन योजना", tutor: "एआई शिक्षक", logout: "डेमो से बाहर जाएँ", class: "कक्षा" },
} satisfies Record<Locale, Record<string, string>>;
