export class SheetError extends Error {
  status: number;
  detail?: string;
  constructor(message: string, status = 422, detail?: string) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}
