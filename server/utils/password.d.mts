export declare function hashPassword(password: string): Promise<string>
export declare function verifyPassword(password: string, almacenado: string): Promise<boolean>
export declare function hashToken(token: string): string
export declare function randomToken(bytes?: number): string
