export const languages = { en: "English", mr: "मराठी", hi: "हिन्दी" } as const;
export type Locale = keyof typeof languages;

export const messages = {
  en: { home: "Home", subjects: "Subjects", why: "Why Jai Hind", login: "Demo login", overview: "Overview", progress: "Progress", planner: "Study planner", tutor: "AI tutor", logout: "Exit demo", class: "Class" },
  mr: { home: "मुख्यपृष्ठ", subjects: "विषय", why: "जय हिंद का?", login: "डेमो लॉगिन", overview: "आढावा", progress: "प्रगती", planner: "अभ्यास नियोजक", tutor: "एआय शिक्षक", logout: "डेमोमधून बाहेर पडा", class: "इयत्ता" },
  hi: { home: "मुखपृष्ठ", subjects: "विषय", why: "जय हिंद क्यों?", login: "डेमो लॉगिन", overview: "अवलोकन", progress: "प्रगति", planner: "अध्ययन योजना", tutor: "एआई शिक्षक", logout: "डेमो से बाहर जाएँ", class: "कक्षा" },
} satisfies Record<Locale, Record<string, string>>;

export const workspaceMessages = {
  en: { assignments: "Assignments", classroom: "Classroom", school: "School life", directory: "School directory", theme: "Appearance", light: "Light", dark: "Dark", switch: "Switch demo profile", daily: "Daily learning goal", recommended: "Recommended practice", weekly: "Weekly progress report", hint: "Give me a hint", example: "Show a worked example", steps: "Explain step by step", question: "Your question", send: "Send", next: "Next", done: "Get started", onboarding: "Your demo workspace", clear: "Clear conversation" },
  mr: { assignments: "गृहपाठ", classroom: "वर्ग व्यवस्थापन", school: "शालेय उपक्रम", directory: "शाळेची निर्देशिका", theme: "दृश्यरूप", light: "फिकट", dark: "गडद", switch: "डेमो प्रोफाइल बदला", daily: "दैनंदिन अभ्यासाचे उद्दिष्ट", recommended: "सुचवलेला सराव", weekly: "साप्ताहिक प्रगती अहवाल", hint: "मला संकेत द्या", example: "सोडवलेले उदाहरण दाखवा", steps: "टप्प्याटप्प्याने समजावून सांगा", question: "तुमचा प्रश्न", send: "पाठवा", next: "पुढे", done: "सुरू करा", onboarding: "तुमचे डेमो कार्यक्षेत्र", clear: "संवाद हटवा" },
  hi: { assignments: "गृहकार्य", classroom: "कक्षा प्रबंधन", school: "विद्यालय गतिविधियाँ", directory: "विद्यालय निर्देशिका", theme: "दिखावट", light: "हल्की", dark: "गहरी", switch: "डेमो प्रोफ़ाइल बदलें", daily: "दैनिक अध्ययन लक्ष्य", recommended: "सुझाया गया अभ्यास", weekly: "साप्ताहिक प्रगति रिपोर्ट", hint: "मुझे संकेत दें", example: "हल किया हुआ उदाहरण दिखाएँ", steps: "चरण दर चरण समझाएँ", question: "आपका प्रश्न", send: "भेजें", next: "आगे", done: "शुरू करें", onboarding: "आपका डेमो कार्यक्षेत्र", clear: "बातचीत मिटाएँ" },
} satisfies Record<Locale, Record<string, string>>;
