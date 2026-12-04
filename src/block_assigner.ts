import { Atlas, TAtlasBlock } from './atlas';
import { RGBA, RGBA_255, RGBAUtil, OklabUtil } from './colour';
import { AppMath } from './math';
import { Palette } from './palette';
import { AppTypes, ColourSpace, TOptional } from './util';
import { ASSERT } from './util/error_util';

export type TBlockCollection = {
    blocks: Map<AppTypes.TNamespacedBlockName, TAtlasBlock>,
    cache: Map<BigInt, TAtlasBlock>,
}

/* eslint-disable */
export enum EFaceVisibility {
    None = 0,
    Up = 1 << 0,
    Down = 1 << 1,
    North = 1 << 2,
    East = 1 << 3,
    South = 1 << 4,
    West = 1 << 5,
}
/* eslint-enable */

/**
 * A new instance of AtlasPalette is created each time
 * a new voxel mesh is voxelised.
 */
export class AtlasPalette {
    private _atlas: Atlas;
    private _palette: Palette;
    private static _contextCache = new WeakMap<TAtlasBlock, Map<number, { colour: RGBA, std: number, lab: OklabUtil.Oklab }>>();

    public constructor(atlas: Atlas, palette: Palette) {
        this._atlas = atlas;
        this._palette = palette;

        this._palette.removeMissingAtlasBlocks(this._atlas);
    }

    public createBlockCollection(blocksToExclude: AppTypes.TNamespacedBlockName[]): TBlockCollection {
        const blocksNamesToUse = this._palette.getBlocks();
        {
            // Remove excluded blocks
            for (const blockToExclude of blocksToExclude) {
                const index = blocksNamesToUse.indexOf(blockToExclude);
                if (index != -1) {
                    blocksNamesToUse.splice(index, 1);
                }
            }
        }

        const blocksToUse: TBlockCollection = {
            blocks: new Map(),
            cache: new Map(),
        };

        const atlasBlocks = this._atlas.getBlocks();
        {
            // Only add block data for blocks in the palette
            atlasBlocks.forEach((atlasBlock, blockName) => {
                if (blocksNamesToUse.includes(blockName)) {
                    blocksToUse.blocks.set(blockName, atlasBlock);
                }
            });
        }

        ASSERT(blocksToUse.blocks.size >= 1, 'Must have at least one block cached');
        return blocksToUse;
    }

    /**
     * Convert a colour into a Minecraft block.
     * @param colour The colour that the returned block should match with.
     * @param resolution The colour accuracy, a uint8 from 1 to 255, inclusive.
     * @param blockToExclude A list of blocks that should not be used, this should be a subset of the palette blocks.
     * @returns
     */
    public getBlock(colour: RGBA_255, blockCollection: TBlockCollection, faceVisibility: EFaceVisibility, errorWeight: number, colourSpace: ColourSpace = ColourSpace.RGB) {
        const colourHash = RGBAUtil.hash255(colour);
        const contextHash: BigInt = (BigInt(colourHash) << BigInt(6)) + BigInt(faceVisibility);

        // If we've already calculated the block associated with this colour, return it.
        const cachedBlock = blockCollection.cache.get(contextHash);
        if (cachedBlock !== undefined) {
            return cachedBlock;
        }

        // Find closest block in colour
        let minError = Infinity;
        let blockChoice: TOptional<TAtlasBlock>;
        {
            const target = RGBAUtil.fromRGBA255(colour);
            const useOklab = colourSpace !== ColourSpace.RGB;
            const targetLab = useOklab ? OklabUtil.fromRGBA(target) : undefined;

            blockCollection.blocks.forEach((blockData) => {
                const context = AtlasPalette._getContext(blockData, faceVisibility);
                const rgbError = useOklab ?
                    OklabUtil.squaredDistance(targetLab!, context.lab, target.a - context.colour.a) :
                    RGBAUtil.squaredDistance(target, context.colour);
                const totalError = AppMath.lerp(errorWeight, rgbError, context.std);
                if (totalError < minError) {
                    minError = totalError;
                    blockChoice = blockData;
                }
            });
        }

        if (blockChoice !== undefined) {
            blockCollection.cache.set(contextHash, blockChoice);
            return blockChoice;
        }

        ASSERT(false, 'Unreachable, always at least one possible block');
    }

    public static getContextualFaceAverage(block: TAtlasBlock, faceVisibility: EFaceVisibility) {
        const averageColour: RGBA = { r: 0, g: 0, b: 0, a: 0 };
        let averageStd: number = 0.0; // Taking the average of a std is a bit naughty
        let count = 0;
        if (faceVisibility & EFaceVisibility.Up) {
            RGBAUtil.add(averageColour, block.faces.up.colour);
            averageStd += block.faces.up.std;
            ++count;
        }
        if (faceVisibility & EFaceVisibility.Down) {
            RGBAUtil.add(averageColour, block.faces.down.colour);
            averageStd += block.faces.down.std;
            ++count;
        }
        if (faceVisibility & EFaceVisibility.North) {
            RGBAUtil.add(averageColour, block.faces.north.colour);
            averageStd += block.faces.north.std;
            ++count;
        }
        if (faceVisibility & EFaceVisibility.East) {
            RGBAUtil.add(averageColour, block.faces.east.colour);
            averageStd += block.faces.east.std;
            ++count;
        }
        if (faceVisibility & EFaceVisibility.South) {
            RGBAUtil.add(averageColour, block.faces.south.colour);
            averageStd += block.faces.south.std;
            ++count;
        }
        if (faceVisibility & EFaceVisibility.West) {
            RGBAUtil.add(averageColour, block.faces.west.colour);
            averageStd += block.faces.west.std;
            ++count;
        }
        averageColour.r /= count;
        averageColour.g /= count;
        averageColour.b /= count;
        averageColour.a /= count;
        return {
            colour: averageColour,
            std: averageStd / count,
        };
    }

    private static _getContext(block: TAtlasBlock, faceVisibility: EFaceVisibility) {
        let perBlock = AtlasPalette._contextCache.get(block);
        if (perBlock === undefined) {
            perBlock = new Map();
            AtlasPalette._contextCache.set(block, perBlock);
        }
        let entry = perBlock.get(faceVisibility);
        if (entry === undefined) {
            const base = faceVisibility !== EFaceVisibility.None ?
                AtlasPalette.getContextualFaceAverage(block, faceVisibility) :
                { colour: block.colour, std: 0.0 };
            entry = { colour: base.colour, std: base.std, lab: OklabUtil.fromRGBA(base.colour) };
            perBlock.set(faceVisibility, entry);
        }
        return entry;
    }
}
