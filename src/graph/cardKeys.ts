import type {KeyboardEvent} from 'react';

/** The keys a card's body keeps from the canvas and the app: they would delete or leave the card while one of its
 *  fields is in use. Every other key goes on (Ctrl+S, Ctrl+O, F7 work with the cursor in a field). Every card body
 *  uses this one: a card that stopped all keys swallowed Save without a word. */
export function keepCardKeys(e: KeyboardEvent) {
  if (e.key === 'Delete' || e.key === 'Backspace' || e.key === 'Escape' || e.nativeEvent.isComposing)
    e.stopPropagation();
}
