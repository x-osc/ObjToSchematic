import { parseMtl, TMtlMaterial } from '../../importers/mtl_parser';
import { LOC } from '../../localiser';
import { TImageRawWrap } from '../../texture';
import { UIUtil } from '../../util/ui_util';
import { ConfigComponent } from './config';

export type TMaterialFiles = {
    mtlName?: string,
    defs: Map<string, TMtlMaterial>,
    images: Map<string, { fileName: string, image: TImageRawWrap }>,
};

const empty = (): TMaterialFiles => ({ defs: new Map(), images: new Map() });

/**
 * A .mtl input followed by one image picker per texture file the .mtl references.
 */
export class MaterialFilesComponent extends ConfigComponent<TMaterialFiles, HTMLDivElement> {
    private _pickingFor: string | null = null;

    public constructor() {
        super(empty());
    }

    /** Forget everything (new model), without notifying listeners. */
    public reset() {
        this.setDefaultValue(empty());
    }

    public getImages() {
        const images = new Map<string, TImageRawWrap>();
        this.getValue().images.forEach((entry, name) => images.set(name, entry.image));
        return images;
    }

    private _neededTextures() {
        const needed = new Set<string>();
        this.getValue().defs.forEach((def) => {
            if (def.texture !== undefined) {
                needed.add(def.texture);
            }
        });
        return Array.from(needed);
    }

    private static _read(file: File): Promise<TImageRawWrap> {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                if (typeof reader.result === 'string') {
                    resolve({ filetype: file.type === 'image/jpeg' ? 'jpg' : 'png', raw: reader.result });
                } else {
                    reject(Error());
                }
            };
            reader.readAsDataURL(file);
        });
    }

    protected override _generateInnerHTML(): string {
        const id = this._getId();
        return `
            <div class="row-container" style="width: 100%; gap: 6px;">
                <div class="struct-prop" id="${id}-mtl"></div>
                <div class="row-container" id="${id}-list" style="gap: 6px;"></div>
            </div>
            <input type="file" accept=".mtl" style="display: none;" id="${id}-mtl-input">
            <input type="file" accept="image/png,image/jpeg" style="display: none;" id="${id}-tex-input">
        `;
    }

    public override registerEvents(): void {
        const id = this._getId();
        const mtlInput = UIUtil.getElementById(id + '-mtl-input') as HTMLInputElement;
        const texInput = UIUtil.getElementById(id + '-tex-input') as HTMLInputElement;

        UIUtil.getElementById(id + '-mtl').addEventListener('click', () => {
            if (this.enabled) {
                mtlInput.click();
            }
        });

        mtlInput.addEventListener('change', async () => {
            const file = mtlInput.files?.item(0);
            mtlInput.value = ''; // So picking the same file again still fires
            if (!file) {
                return;
            }
            const value = this.getValue();
            value.mtlName = file.name;
            value.defs = parseMtl(await file.text());
            // Forget images for textures the new .mtl doesn't use
            const needed = this._neededTextures();
            Array.from(value.images.keys()).forEach((name) => {
                if (!needed.includes(name)) {
                    value.images.delete(name);
                }
            });
            this._setValue(value);
        });

        texInput.addEventListener('change', async () => {
            const file = texInput.files?.item(0);
            texInput.value = '';
            if (!file || this._pickingFor === null) {
                return;
            }
            const value = this.getValue();
            value.images.set(this._pickingFor, { fileName: file.name, image: await MaterialFilesComponent._read(file) });
            this._setValue(value);
        });
    }

    public override finalise(): void {
        super.finalise();
        this._render();
    }

    protected override _onValueChanged(): void {
        this._render();
    }

    protected override _onEnabledChanged(): void {
        super._onEnabledChanged();
        this._render();
    }

    private _row(element: HTMLElement, left: string, right: string, onClick: () => void) {
        element.className = `struct-prop ${this.enabled ? '' : 'disabled'}`;
        element.style.cssText = 'cursor: pointer; display: flex; justify-content: space-between; gap: 8px;';
        element.textContent = '';
        const a = document.createElement('span');
        a.textContent = left;
        const b = document.createElement('span');
        b.textContent = right;
        element.appendChild(a);
        element.appendChild(b);
        element.addEventListener('click', () => {
            if (this.enabled) {
                onClick();
            }
        });
    }

    private _render() {
        const id = this._getId();
        const mtlElement = document.getElementById(id + '-mtl');
        const list = document.getElementById(id + '-list');
        const texInput = document.getElementById(id + '-tex-input') as HTMLInputElement | null;
        if (mtlElement === null || list === null || texInput === null) {
            return;
        }
        const { mtlName, images } = this.getValue();

        // Replace the node so old click listeners don't pile up
        const freshMtl = mtlElement.cloneNode(false) as HTMLElement;
        mtlElement.replaceWith(freshMtl);
        freshMtl.id = id + '-mtl';
        this._row(freshMtl, LOC('materials.components.mtl_file'), mtlName ?? LOC('materials.components.no_mtl'), () => {
            (document.getElementById(id + '-mtl-input') as HTMLInputElement).click();
        });

        if (mtlName !== undefined) {
            const remove = document.createElement('span');
            remove.textContent = '×';
            remove.style.marginLeft = '8px';
            remove.addEventListener('click', (e) => {
                e.stopPropagation();
                if (this.enabled) {
                    this._setValue(empty());
                }
            });
            freshMtl.appendChild(remove);
        }

        list.textContent = '';
        this._neededTextures().forEach((name) => {
            const row = document.createElement('div');
            const picked = images.get(name);
            this._row(row, name, picked !== undefined ? '✓ ' + picked.fileName : LOC('materials.components.choose_image'), () => {
                this._pickingFor = name;
                texInput.click();
            });
            list.appendChild(row);
        });
    }

    public hasMtl() {
        return this.getValue().mtlName !== undefined;
    }
}
