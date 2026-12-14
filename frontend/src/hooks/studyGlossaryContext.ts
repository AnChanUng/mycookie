import { createContext, useContext } from 'react';

export const GlossaryContext = createContext(null);
export const useGlossary = () => useContext(GlossaryContext);
