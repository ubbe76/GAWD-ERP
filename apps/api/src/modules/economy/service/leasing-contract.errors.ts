// Leasingavtal — the register's domain errors. The route maps them to a
// status; the code is derived from the class name (error-body.ts) and the
// Swedish text lives in the web's dictionary (lib/errorMessages.ts).

// 404
export class LeasingContractNotFoundError extends Error {
  constructor(id: string) {
    super(`Leasing contract ${id} not found`);
    this.name = "LeasingContractNotFoundError";
  }
}

// 404: Leasegivare is not a supplier in the register.
export class LeasingSupplierNotFoundError extends Error {
  constructor(id: string) {
    super(`Supplier ${id} not found`);
    this.name = "LeasingSupplierNotFoundError";
  }
}

// 404: the återkommande verifikat does not exist (any more).
export class LeasingRecurringNotFoundError extends Error {
  constructor(id: string) {
    super(`Recurring verification ${id} not found`);
    this.name = "LeasingRecurringNotFoundError";
  }
}

// 409: one återkommande verifikat belongs to at most one contract.
export class LeasingRecurringAlreadyLinkedError extends Error {
  constructor(readonly contractNumber: string | null) {
    super(`The recurring verification already belongs to leasing contract ${contractNumber ?? "(unknown)"}`);
    this.name = "LeasingRecurringAlreadyLinkedError";
  }
}

// 400: a rule that spans fields, tested on the merged row of a PATCH (the
// term is a multiple of the payment interval, the notice period is shorter
// than the term). `field` is the field at fault.
export class InvalidLeasingContractError extends Error {
  constructor(
    readonly field: string,
    message: string
  ) {
    super(message);
    this.name = "InvalidLeasingContractError";
  }
}

// 400: Avslutat is before the contract's start date.
export class InvalidLeasingEndDateError extends Error {
  constructor(startDate: string) {
    super(`endedOn must not be before the contract's start date ${startDate}`);
    this.name = "InvalidLeasingEndDateError";
  }
}

// 409: Avsluta avtal on a contract that is already ended.
export class LeasingContractAlreadyEndedError extends Error {
  constructor(contractNumber: string) {
    super(`Leasing contract ${contractNumber} is already ended`);
    this.name = "LeasingContractAlreadyEndedError";
  }
}

// 409: Öppna igen on a contract that is not ended.
export class LeasingContractNotEndedError extends Error {
  constructor(contractNumber: string) {
    super(`Leasing contract ${contractNumber} is not ended`);
    this.name = "LeasingContractNotEndedError";
  }
}

// 404
export class LeasingContractFileNotFoundError extends Error {
  constructor(id: string) {
    super(`File ${id} not found on the leasing contract`);
    this.name = "LeasingContractFileNotFoundError";
  }
}

// 400: only PDF, JPEG and PNG whose first bytes match the type.
export class InvalidLeasingContractFileTypeError extends Error {
  constructor(contentType: string) {
    super(`File type ${contentType} is not supported — upload PDF, JPEG or PNG`);
    this.name = "InvalidLeasingContractFileTypeError";
  }
}

// 400: the file is over 20 MB (@fastify/multipart's FST_REQ_FILE_TOO_LARGE,
// or a truncated stream, mapped by the route).
export class LeasingContractFileTooLargeError extends Error {
  constructor() {
    super("The file is too large — at most 20 MB");
    this.name = "LeasingContractFileTooLargeError";
  }
}
