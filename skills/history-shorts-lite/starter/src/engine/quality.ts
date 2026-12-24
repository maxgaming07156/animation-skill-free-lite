// What keeps this version fast on a laptop without a graphics card. Raise one number at a time if a machine has room.
export const Q = {
  /** Anti-aliasing samples. */
  msaa: 4,
  /** Steps of the light-shaft haze. The most expensive number here. */
  airSteps: 8,
  bloomHeight: 640,
  bloomLevels: 5,
  shadowMap: 1024,
  faceTexture: 512,
  /** Texture sharpness at grazing angles. */
  anisotropy: 4,
  /** Size of lake reflections, 1 = full. */
  reflection: 0.45,
};
