import { RGBAColours, RGBAUtil } from './colour';
import { TMtlMaterial } from './importers/mtl_parser';
import { MaterialMap, MaterialType } from './mesh';
import { EImageChannel, TImageRawWrap, TTransparencyTypes } from './texture';
import { ASSERT } from './util/error_util';

export class MaterialMapManager {
    public materials: MaterialMap;

    public constructor(materials: MaterialMap) {
        this.materials = materials;
    }

    public changeTransparencyType(materialName: string, newTransparencyType: TTransparencyTypes) {
        const currentMaterial = this.materials.get(materialName);
        ASSERT(currentMaterial !== undefined, 'Cannot change transparency type of non-existent material');
        ASSERT(currentMaterial.type === MaterialType.textured);

        switch (newTransparencyType) {
            case 'None':
                currentMaterial.transparency = { type: 'None' };
                break;
            case 'UseAlphaMap':
                currentMaterial.transparency = {
                    type: 'UseAlphaMap',
                    alpha: undefined,
                    channel: EImageChannel.R,
                };
                break;
            case 'UseAlphaValue':
                currentMaterial.transparency = {
                    type: 'UseAlphaValue',
                    alpha: 1.0,
                };
                break;
            case 'UseDiffuseMapAlphaChannel':
                currentMaterial.transparency = {
                    type: 'UseDiffuseMapAlphaChannel',
                };
                break;
        }

        this.materials.set(materialName, currentMaterial);
    }

    /**
     * Convert a material to a new type, i.e. textured to solid.
     * Will return if the material is already the given type.
     */
    public changeMaterialType(materialName: string, newMaterialType: MaterialType) {
        const currentMaterial = this.materials.get(materialName);
        ASSERT(currentMaterial !== undefined, 'Cannot change material type of non-existent material');

        if (currentMaterial.type === newMaterialType) {
            return;
        }

        switch (newMaterialType) {
            case MaterialType.solid:
                ASSERT(currentMaterial.type === MaterialType.textured, 'Old material expect to be texture');
                this.materials.set(materialName, {
                    type: MaterialType.solid,
                    colour: RGBAUtil.randomPretty(),
                    canBeTextured: true,
                    needsAttention: true,
                });
                break;
            case MaterialType.textured:
                ASSERT(currentMaterial.type === MaterialType.solid, 'Old material expect to be solid');
                this.materials.set(materialName, {
                    type: MaterialType.textured,
                    transparency: {
                        type: 'UseDiffuseMapAlphaChannel',
                    },
                    extension: 'repeat',
                    interpolation: 'linear',
                    needsAttention: true,
                    diffuse: undefined,
                });
                break;
        }
    }

    /**
     * Applies a parsed .mtl to the materials the model already has, matched by name.
     * Materials with a map_Kd become textured and share the image picked for that file.
     */
    public applyMtl(defs: Map<string, TMtlMaterial>, images: Map<string, TImageRawWrap>) {
        defs.forEach((def, name) => {
            const current = this.materials.get(name);
            if (current === undefined) {
                return;
            }
            if (def.texture !== undefined) {
                const diffuse = images.get(def.texture);
                this.materials.set(name, {
                    type: MaterialType.textured,
                    diffuse: diffuse,
                    interpolation: 'linear',
                    extension: current.type === MaterialType.textured ? current.extension : 'repeat',
                    transparency: def.alpha < 1 ? { type: 'UseAlphaValue', alpha: def.alpha } : { type: 'UseDiffuseMapAlphaChannel' },
                    needsAttention: diffuse === undefined,
                });
            } else {
                this.materials.set(name, {
                    type: MaterialType.solid,
                    colour: { r: def.colour.r, g: def.colour.g, b: def.colour.b, a: def.alpha },
                    canBeTextured: current.type === MaterialType.textured || current.canBeTextured,
                    needsAttention: false,
                });
            }
        });
    }
}
