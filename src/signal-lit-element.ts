import {LitElement} from 'lit';
import {SignalWatcher} from '@lit-labs/signals';

type Constructor<T> = new (...args: any[]) => T;

export const SignalLitElement: typeof LitElement = (
  SignalWatcher as <T extends Constructor<LitElement>>(base: T) => T
)(LitElement);
