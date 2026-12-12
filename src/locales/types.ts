/** Source English plus Telugu, Hindi and Odia. Canonical values never enter this catalog. */
export type MessageRow = readonly [english: string, telugu: string, hindi: string, odia: string];
export type MessageValues = Readonly<Record<string, string | number>>;
