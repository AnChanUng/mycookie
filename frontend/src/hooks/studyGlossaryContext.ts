import { createContext, useContext } from 'react';
import type { GlossaryStore } from '../types/glossary';

export const GlossaryContext = createContext<GlossaryStore | null>(null);
export const useGlossary = () => useContext(GlossaryContext);
