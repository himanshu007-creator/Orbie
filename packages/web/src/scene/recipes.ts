import type { Style } from '@receipts/core';
import { PALETTE as P } from './palette.ts';
import type { Vec3 } from './layout.ts';

export interface Part {
  shape: 'box' | 'cyl' | 'sph';
  /** box: [w, h, d] · cyl: [radius, height] · sph: [radius] */
  size: number[];
  pos: Vec3;
  color: string;
  glow?: string;
  rot?: Vec3;
  /** Rotates about this point (the dial needle). */
  pivot?: Vec3;
}
export type Fx = 'light' | 'flicker' | 'steam' | 'breathe' | 'dial' | 'lock';
export interface Recipe {
  parts: Part[];
  fx?: Fx;
  /** How strongly the glow shimmers when on (fraction of intensity). */
  flicker?: number;
}

const WOOD = '#B9805F';
const METAL = '#6B5A8E';

const pendant: Recipe = {
  fx: 'light',
  parts: [
    { shape: 'cyl', size: [0.012, 1.0], pos: [0, 1.95, 0], color: METAL },
    { shape: 'sph', size: [0.24], pos: [0, 1.4, 0], color: P.lamp, glow: P.lamp },
  ],
};
const floorLamp: Recipe = {
  fx: 'flicker',
  flicker: 0.03,
  parts: [
    { shape: 'cyl', size: [0.18, 0.04], pos: [0, 0.02, 0], color: METAL },
    { shape: 'cyl', size: [0.025, 1.3], pos: [0, 0.67, 0], color: METAL },
    { shape: 'cyl', size: [0.26, 0.32], pos: [0, 1.45, 0], color: P.lamp, glow: P.lamp },
  ],
};
const tableLamp: Recipe = {
  fx: 'flicker',
  flicker: 0.03,
  parts: [
    { shape: 'box', size: [0.55, 0.5, 0.45], pos: [0, 0.25, 0], color: WOOD },
    { shape: 'sph', size: [0.17], pos: [0, 0.67, 0], color: P.lamp, glow: P.lamp },
  ],
};

const sconce: Recipe = {
  fx: 'flicker',
  flicker: 0.03,
  parts: [
    { shape: 'box', size: [0.14, 0.2, 0.08], pos: [0, 1.5, 0], color: METAL },
    { shape: 'sph', size: [0.15], pos: [0, 1.62, 0.1], color: P.lamp, glow: P.lamp },
  ],
};

const plug: Recipe = {
  parts: [
    { shape: 'box', size: [0.4, 0.3, 0.3], pos: [0, 0.15, 0], color: '#D9D2EA' },
    { shape: 'sph', size: [0.04], pos: [0.12, 0.3, 0.16], color: P.unlocked, glow: P.unlocked },
  ],
};

/** One recipe per style: any device of that style looks the same wherever the layout puts it. */
export const RECIPES: Record<Style, Recipe> = {
  pendant,
  lamp: floorLamp,
  table: tableLamp,
  sconce,
  plug,
  strip: {
    fx: 'flicker',
    flicker: 0.03,
    parts: [{ shape: 'box', size: [1.7, 0.06, 0.08], pos: [0, 1.1, 0], color: P.lamp, glow: P.lamp }],
  },
  tv: {
    fx: 'flicker',
    flicker: 0.12,
    parts: [
      { shape: 'box', size: [1.5, 0.5, 0.45], pos: [0, 0.25, 0], color: WOOD },
      { shape: 'box', size: [1.25, 0.72, 0.07], pos: [0, 0.9, 0], color: '#26203A', glow: P.tv },
    ],
  },
  heater: {
    parts: [
      { shape: 'box', size: [0.75, 0.55, 0.28], pos: [0, 0.28, 0], color: '#D9D2EA' },
      { shape: 'box', size: [0.6, 0.35, 0.04], pos: [0, 0.3, 0.15], color: P.heater, glow: P.heater },
    ],
  },
  coffee: {
    fx: 'steam',
    parts: [
      { shape: 'box', size: [0.42, 0.08, 0.36], pos: [0, 0.04, 0], color: '#2D2640' },
      { shape: 'box', size: [0.3, 0.42, 0.26], pos: [0, 0.3, -0.04], color: '#E8E1F5' },
      { shape: 'cyl', size: [0.075, 0.2], pos: [0, 0.18, 0.12], color: '#CDB8FF' },
      { shape: 'sph', size: [0.035], pos: [0.1, 0.45, 0.1], color: P.unlocked, glow: P.unlocked },
    ],
  },
  grow: {
    fx: 'light',
    parts: [
      { shape: 'box', size: [1.7, 0.5, 0.75], pos: [0, 0.25, 0], color: WOOD },
      { shape: 'sph', size: [0.2], pos: [-0.5, 0.65, 0], color: '#58C27A', glow: P.grow },
      { shape: 'sph', size: [0.24], pos: [0, 0.68, 0], color: '#4DB36F', glow: P.grow },
      { shape: 'sph', size: [0.2], pos: [0.5, 0.65, 0], color: '#58C27A', glow: P.grow },
      { shape: 'box', size: [1.6, 0.06, 0.14], pos: [0, 1.5, 0], color: P.grow, glow: P.grow },
    ],
  },
  freezer: {
    fx: 'breathe',
    parts: [
      { shape: 'box', size: [1.3, 0.75, 0.75], pos: [0, 0.375, 0], color: '#EAF6FF' },
      { shape: 'box', size: [1.34, 0.08, 0.79], pos: [0, 0.79, 0], color: '#BFE3F5' },
      { shape: 'box', size: [1.36, 0.04, 0.81], pos: [0, 0.7, 0], color: P.freezer, glow: P.freezer },
    ],
  },
  lock: {
    fx: 'lock',
    parts: [
      { shape: 'box', size: [0.1, 2.1, 1.0], pos: [0, 1.05, 0], color: '#8A5A44' },
      {
        shape: 'cyl',
        size: [0.09, 0.16],
        pos: [0.1, 1.05, 0.32],
        color: P.unlocked,
        glow: P.unlocked,
        rot: [0, 0, Math.PI / 2],
      },
    ],
  },
  dial: {
    fx: 'dial',
    parts: [
      { shape: 'cyl', size: [0.34, 0.08], pos: [0, 1.1, 0], color: '#E8E1F5', rot: [Math.PI / 2, 0, 0] },
      {
        shape: 'box',
        size: [0.04, 0.26, 0.03],
        pos: [0, 0.13, 0.06],
        pivot: [0, 1.1, 0],
        color: P.heater,
        glow: P.heater,
      },
    ],
  },
};
