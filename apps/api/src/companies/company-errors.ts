// The receiver's own answers, before a company's app has the call. Swedish
// messages: they can reach screens that show them raw.

// The company exists but its database is not open: it is being migrated, or
// it failed and is tried again. Always 503, never another company's data and
// never 401 (the web keeps the session on 5xx, lib/api.ts checkSession).
export class CompanyUnavailableError extends Error {
  constructor(starting: boolean) {
    super(
      starting
        ? "gawd startar. Försök igen om en stund."
        : "Databasen går inte att öppna just nu. gawd försöker igen varje minut."
    );
    this.name = "CompanyUnavailableError";
  }
}

export class CompanyNotFoundError extends Error {
  constructor() {
    super("Företaget finns inte i den här installationen.");
    this.name = "CompanyNotFoundError";
  }
}

// A signed-in call that does not say which company it is for. With one
// company there is nothing to ask; with several, guessing could write in the
// wrong one.
export class CompanyNotStatedError extends Error {
  constructor() {
    super("Installationen har flera företag, och sidan sa inte vilket. Ladda om sidan.");
    this.name = "CompanyNotStatedError";
  }
}
