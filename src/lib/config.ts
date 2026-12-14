import "server-only";

export const APP_TIME_ZONE = process.env.APP_TIME_ZONE ?? "Asia/Tokyo";
export const SESSION_IDLE_DAYS = 30;
export const SESSION_ABSOLUTE_DAYS = 180;
export const SESSION_COOKIE_NAME = process.env.NODE_ENV === "production" ? "__Host-meal_session" : "meal_session";
export const SESSION_COOKIE_SECURE = process.env.NODE_ENV === "production" || process.env.SESSION_COOKIE_SECURE === "true";
