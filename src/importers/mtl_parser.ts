import { RGBA } from '../colour';

export type TMtlMaterial = { colour: RGBA, alpha: number, texture?: string };

/** map_Kd can have options in front (-s 1 1 1 file.png), strip them and any folders, keep the file name */
export function textureNameOf(value: string) {
    const file = value.trim().replace(/^(?:-[a-z]+(?:\s+-?\d*\.?\d+)*\s+)*/i, '');
    return file.split(/[\\/]/).pop()!;
}

export function parseMtl(text: string): Map<string, TMtlMaterial> {
    const materials = new Map<string, TMtlMaterial>();
    let current: TMtlMaterial | undefined;

    for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.trim();
        const space = line.search(/\s/);
        if (space === -1) {
            continue;
        }
        const key = line.slice(0, space).toLowerCase();
        const value = line.slice(space + 1).trim();

        if (key === 'newmtl') {
            current = { colour: { r: 0.8, g: 0.8, b: 0.8, a: 1.0 }, alpha: 1.0 };
            materials.set(value, current);
        } else if (current !== undefined) {
            if (key === 'kd') {
                const [r, g, b] = value.split(/\s+/).map(parseFloat);
                if (!isNaN(r + g + b)) {
                    current.colour = { r: r, g: g, b: b, a: 1.0 };
                }
            } else if (key === 'd' || key === 'tr') {
                const v = parseFloat(value);
                if (!isNaN(v)) {
                    current.alpha = key === 'd' ? v : 1 - v;
                }
            } else if (key === 'map_kd') {
                current.texture = textureNameOf(value);
            }
        }
    }
    return materials;
}
