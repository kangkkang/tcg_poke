import { browser } from '$app/env';

/** 마우스가 없는 휴대폰·태블릿 */
export const isTouchDevice = browser && matchMedia('(hover: none) and (pointer: coarse)').matches;
