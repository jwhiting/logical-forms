// Stands in for Node's built-in modules when the examples are loaded in a browser.
const no = () => { throw new Error('not available in the browser'); };
export const mkdirSync = () => {};
export const writeFileSync = no;
export const readFileSync = no;
export const deflateSync = no;
export const crc32 = no;
