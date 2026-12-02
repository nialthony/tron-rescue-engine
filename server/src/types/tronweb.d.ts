declare module 'tronweb' {
  class TronWeb {
    constructor(options?: Record<string, unknown>);
    static isAddress(address: string): boolean;
    isAddress(address: string): boolean;
    static address: {
      fromPrivateKey(privateKey: string): string;
      toHex(address: string): string;
      fromHex(address: string): string;
    };
    static version: string;
    trx: Record<string, unknown>;
    transactionBuilder: Record<string, unknown>;
    fullNode: Record<string, unknown>;
    solidityNode: Record<string, unknown>;
    eventServer: Record<string, unknown>;
    [key: string]: unknown;
  }
  export default TronWeb;
  export { TronWeb };
}