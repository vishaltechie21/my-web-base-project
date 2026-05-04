import React, { createContext, useState, useContext, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Theme = 'light' | 'dark';

interface ThemeColors {
    background: string;
    text: string;
    cardBackground: string;
    itemBackground: string;
    subText: string;
    border: string;
    headerBackground: string;
    iconBackground: string;
    inputBackground: string;

    // Brand Colors
    primary: string;
    secondary: string;
    accent: string;

    // Status Colors
    success: string;
    warning: string;
    error: string;
    info: string;
    white: string;
}

interface ThemeContextType {
    theme: Theme;
    toggleTheme: () => void;
    colors: ThemeColors;
}

const lightColors: ThemeColors = {
    background: '#F3F4F6',
    text: '#091130',
    cardBackground: '#FFFFFF',
    itemBackground: '#FFFFFF',
    subText: '#64748B',
    border: '#E5E7EB',
    headerBackground: '#FFFFFF',
    iconBackground: '#E0F2F1',
    inputBackground: '#F9F9F9',

    primary: '#20B2AA',
    secondary: '#008B8B',
    accent: '#7FFFD4',
    success: '#10B981',
    warning: '#FFA500',
    error: '#EF4444',
    info: '#007AFF',
    white: '#FFFFFF',
};

const darkColors: ThemeColors = {
    background: '#0F172A',
    text: '#F1F5F9',
    cardBackground: '#1E293B',
    itemBackground: '#1E293B',
    subText: '#94A3B8',
    border: '#334155',
    headerBackground: '#1E293B',
    iconBackground: '#334155',
    inputBackground: '#0F172A', // Darker background for inputs

    primary: '#2DD4BF', // Brighter Teal for Dark Mode
    secondary: '#14B8A6',
    accent: '#0D9488',
    success: '#34D399',
    warning: '#FBBF24',
    error: '#F87171',
    info: '#60A5FA',
    white: '#FFFFFF',
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
    const [theme, setTheme] = useState<Theme>('light');

    useEffect(() => {
        const loadTheme = async () => {
            try {
                const storedTheme = await AsyncStorage.getItem('app_theme');
                if (storedTheme) {
                    setTheme(storedTheme as Theme);
                }
            } catch (error) {
                console.error('Failed to load theme', error);
            }
        };
        loadTheme();
    }, []);

    const toggleTheme = async () => {
        const newTheme = theme === 'light' ? 'dark' : 'light';
        setTheme(newTheme);
        try {
            await AsyncStorage.setItem('app_theme', newTheme);
        } catch (error) {
            console.error('Failed to save theme', error);
        }
    };

    const colors = theme === 'light' ? lightColors : darkColors;

    return (
        <ThemeContext.Provider value={{ theme, toggleTheme, colors }}>
            {children}
        </ThemeContext.Provider>
    );
};

export const useTheme = () => {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
};
