// The screens get the store (src/data/store.js) through React context, so tests can hand them a fake one.
import { createContext, useContext } from 'react';
import { store } from '../data/store.js';

export const StoreContext = createContext(store);
export const useStore = () => useContext(StoreContext);
