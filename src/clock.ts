/** Horloge injectable : toutes les règles de date la lisent, les tests la figent. */
export type Clock = () => Date

export const systemClock: Clock = () => new Date()
