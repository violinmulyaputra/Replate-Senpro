export function readFavorites(storage?: Pick<Storage, 'getItem'> | null): number[]
export function setFavorite(storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined, id: number, favorite: boolean): boolean
