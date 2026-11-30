import { Mesh } from '../mesh';

export abstract class IImporter {
    public abstract import(file: File, companions?: File[]): Promise<Mesh>;
}
