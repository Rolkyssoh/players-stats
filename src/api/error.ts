/** Erreur renvoyée par Rust : `field` désigne la saisie refusée, s'il y en a une. */
export class AppError extends Error {
  constructor(
    message: string,
    readonly field: string | null = null,
  ) {
    super(message);
  }

  static from(e: unknown): AppError {
    if (e instanceof AppError) return e;
    if (typeof e === "object" && e !== null && "message" in e) {
      const field = "field" in e && typeof e.field === "string" ? e.field : null;
      return new AppError(String(e.message), field);
    }
    return new AppError(String(e));
  }
}
