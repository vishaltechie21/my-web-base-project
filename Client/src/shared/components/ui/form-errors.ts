import { createContext } from 'react';

/** Field messages by `htmlFor` id, so each field finds its own. */
export const FormErrorsContext = createContext<Record<string, string>>({});
