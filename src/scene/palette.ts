import type { Family } from '../lib/geology/types';

/** Rock colours, one per muscle family. Also used by the interface, so the legend always matches. */
export const ROCK: Record<Family, string> = {
  chest: '#c9583f',
  back: '#4672b8',
  legs: '#dba23f',
  shoulders: '#2b97a8',
  arms: '#95599f',
  core: '#7f9f47',
  cardio: '#d4647e',
  other: '#93816e',
};
export const FAMILY_NAME: Record<Family, string> = {
  chest: 'chest', back: 'back', legs: 'legs', shoulders: 'shoulders', arms: 'arms', core: 'core',
  cardio: 'cardio', other: 'everything else',
};
export const QUIET_ROCK = '#d8cdb4';
export const ASH = '#2c2632';
export const BEDROCK = '#4a4258';
export const BONE = '#f6ead0';
export const GRASS = '#7fae4a';
