export const CONTENT_SCRIPTS = ["dist/content.js"];

export const IGNORED_CHUNK_SIZE = 500;

export const siteStorageKey = (host) => `site:${host}`;

export const ignoredChunkKey = (host, index) => `ignored:${host}:${index}`;
