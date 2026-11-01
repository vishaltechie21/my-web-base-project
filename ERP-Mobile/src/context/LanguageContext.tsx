import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Language = 'en' | 'hi';

interface Translations {
    [key: string]: {
        en: string;
        hi: string;
    };
}

export const translations: Translations = {
    supportHelp: { en: 'Support & Help', hi: 'सहायता और मदद' },
    howCanWeHelp: { en: 'How can we help?', hi: 'हम आपकी क्या सहायता कर सकते हैं?' },
    searchFaqs: { en: 'Search FAQs, guides...', hi: 'FAQ, गाइड खोजें...' },
    categories: { en: 'Categories', hi: 'श्रेणियाँ' },
    viewAll: { en: 'View All', hi: 'सभी देखें' },
    account: { en: 'Account', hi: 'खाता' },
    accountDesc: { en: 'Profile, security, and settings', hi: 'प्रोफ़ाइल, सुरक्षा और सेटिंग्स' },
    payments: { en: 'Payments', hi: 'भुगतान' },
    paymentsDesc: { en: 'Billing, invoices, and plans', hi: 'बिलिंग, चालान और योजनाएं' },
    listings: { en: 'Listings', hi: 'लिस्टिंग' },
    listingsDesc: { en: 'Inventory and catalog management', hi: 'इन्वेंट्री और कैटलॉग प्रबंधन' },
    technical: { en: 'Technical', hi: 'तकनीकी' },
    technicalDesc: { en: 'API, integrations, and errors', hi: 'API, एकीकरण और त्रुटियां' },
    stillNeedHelp: { en: 'Still need help?', hi: 'अभी भी मदद चाहिए?' },
    liveChatSupport: { en: 'Live Chat Support', hi: 'लाइव चैट सहायता' },
    emailSupport: { en: 'Email Support', hi: 'ईमेल सहायता' },
    avgResponseTime: { en: 'Average response time: < 5 minutes', hi: 'औसत प्रतिक्रिया समय: < 5 मिनट' },
    appFeedback: { en: 'App Feedback', hi: 'ऐप फीडबैक' },
    howWasExperience: { en: 'How was your experience?', hi: 'आपका अनुभव कैसा रहा?' },
    ratingText: { en: 'Rating', hi: 'रेटिंग' },
    feedbackCategory: { en: 'Feedback Category', hi: 'फीडबैक श्रेणी' },
    issue: { en: 'Issue', hi: 'समस्या' },
    suggestion: { en: 'Suggestion', hi: 'सुझाव' },
    appreciation: { en: 'Appreciation', hi: 'सराहना' },
    additionalComments: { en: 'Additional Comments', hi: 'अतिरिक्त टिप्पणियाँ' },
    commentPlaceholder: { en: 'Please tell us what we can improve in Vishray...', hi: 'कृपया हमें बताएं कि हम Vishray में क्या सुधार कर सकते हैं...' },
    screenshots: { en: 'Screenshots (Optional)', hi: 'स्क्रीनशॉट (वैकल्पिक)' },
    upload: { en: 'Upload', hi: 'अपलोड' },
    submitFeedback: { en: 'Submit Feedback', hi: 'फीडबैक भेजें' },
    successMessage: { en: 'Feedback submitted successfully!', hi: 'फीडबैक सफलतापूर्वक भेज दिया गया!' },
    errorMessage: { en: 'Failed to submit feedback. Please try again.', hi: 'फीडबैक भेजने में विफल। कृपया पुन: प्रयास करें।' },
    close: { en: 'Close', hi: 'बंद करें' },
    language: { en: 'Language', hi: 'भाषा' },
    selectLanguage: { en: 'Select Language', hi: 'भाषा चुनें' },
    loginRequired: { en: 'Login Required', hi: 'लॉगिन आवश्यक' },
    pleaseLoginToFeedback: { en: 'Please login to submit feedback.', hi: 'फीडबैक भेजने के लिए कृपया लॉगिन करें।' },
};

interface LanguageContextType {
    language: Language;
    setLanguage: (lang: Language) => void;
    t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [language, setLang] = useState<Language>('en');

    useEffect(() => {
        loadLanguage();
    }, []);

    const loadLanguage = async () => {
        const savedLang = await AsyncStorage.getItem('app_language');
        if (savedLang === 'hi' || savedLang === 'en') {
            setLang(savedLang as Language);
        }
    };

    const setLanguage = async (lang: Language) => {
        setLang(lang);
        await AsyncStorage.setItem('app_language', lang);
    };

    const t = (key: string) => {
        if (!translations[key]) return key;
        return translations[key][language];
    };

    return (
        <LanguageContext.Provider value={{ language, setLanguage, t }}>
            {children}
        </LanguageContext.Provider>
    );
};

export const useLanguage = () => {
    const context = useContext(LanguageContext);
    if (!context) {
        throw new Error('useLanguage must be used within a LanguageProvider');
    }
    return context;
};
