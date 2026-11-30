import { parseMtl } from '../../importers/mtl_parser';
import { LOC } from '../../localiser';
import { UIUtil } from '../../util/ui_util';
import { ConfigComponent } from './config';

export type TMaterialFiles = {
    mtl?: File,
    needed: string[], // texture file names the .mtl references
    textures: Map<string, File>, // picked image per texture name
};

const empty = (): TMaterialFiles => ({ needed: [], textures: new Map() });

/**
 * A .mtl input followed by one image picker per texture file the .mtl references.
 */
export class MaterialFilesComponent extends ConfigComponent<TMaterialFiles, HTMLDivElement> {
    private _pickingFor: string | null = null;

    public constructor() {
        super(empty());
    }

    /** The .mtl plus the picked images, renamed to the names the .mtl uses so the importer can match them. */
    public getFiles(): File[] {
        const { mtl, textures } = this.getValue();
        const files: File[] = [];
        if (mtl !== undefined) {
            files.push(mtl);
        }
        textures.forEach((file, name) => {
            files.push(new File([file], name, { type: file.type }));
        });
        return files;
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

        mtlInput.addEventListener('change', async () => {
            const file = mtlInput.files?.item(0);
            mtlInput.value = ''; // So picking the same file again still fires
            if (!file) {
                return;
            }
            const needed = new Set<string>();
            parseMtl(await file.text()).forEach((material) => {
                if (material.texture !== undefined) {
                    needed.add(material.texture);
                }
            });
            const value = this.getValue();
            value.mtl = file;
            value.needed = Array.from(needed);
            // Forget images for textures the new .mtl doesn't use
            Array.from(value.textures.keys()).forEach((name) => {
                if (!needed.has(name)) {
                    value.textures.delete(name);
                }
            });
            this._setValue(value);
        });

        texInput.addEventListener('change', () => {
            const file = texInput.files?.item(0);
            texInput.value = '';
            if (file && this._pickingFor !== null) {
                const value = this.getValue();
                value.textures.set(this._pickingFor, file);
                this._setValue(value);
            }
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

    private _row(element: HTMLElement, left: string, right: string, onClick: () => void, onRemove?: () => void) {
        element.className = `struct-prop ${this.enabled ? '' : 'disabled'}`;
        element.style.cssText = 'cursor: pointer; display: flex; justify-content: space-between; gap: 8px;';
        element.textContent = '';
        const a = document.createElement('span');
        a.textContent = left;
        const b = document.createElement('span');
        b.textContent = right;
        element.appendChild(a);
        element.appendChild(b);
        if (onRemove !== undefined) {
            const remove = document.createElement('span');
            remove.textContent = '×';
            remove.onclick = (e) => {
                e.stopPropagation();
                if (this.enabled) {
                    onRemove();
                }
            };
            element.appendChild(remove);
        }
        element.onclick = () => {
            if (this.enabled) {
                onClick();
            }
        };
    }

    private _render() {
        const id = this._getId();
        const mtlElement = document.getElementById(id + '-mtl');
        const list = document.getElementById(id + '-list');
        const mtlInput = document.getElementById(id + '-mtl-input') as HTMLInputElement | null;
        const texInput = document.getElementById(id + '-tex-input') as HTMLInputElement | null;
        if (mtlElement === null || list === null || mtlInput === null || texInput === null) {
            return;
        }
        const { mtl, needed, textures } = this.getValue();

        this._row(
            mtlElement,
            LOC('import.components.material_files'),
            mtl !== undefined ? mtl.name : LOC('import.components.no_mtl'),
            () => mtlInput.click(),
            mtl !== undefined ? () => this._setValue(empty()) : undefined,
        );

        list.textContent = '';
        needed.forEach((name) => {
            const row = document.createElement('div');
            const picked = textures.get(name);
            this._row(row, name, picked !== undefined ? '✓ ' + picked.name : LOC('import.components.choose_image'), () => {
                this._pickingFor = name;
                texInput.click();
            });
            list.appendChild(row);
        });
    }
}
