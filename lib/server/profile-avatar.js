// A interface converte a foto em uma miniatura JPEG antes do envio.
export function validateAvatar(value) {
    const fail = () => { throw Object.assign(new Error("Foto de perfil inválida. Escolha novamente a imagem."), { code: 400 }); };
    if (value === "") return "";
    if (typeof value !== "string" || value.length > 32000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) fail();
    const bytes = Buffer.from(value.slice("data:image/jpeg;base64,".length), "base64");
    if (bytes.length > 24000 || bytes.length < 12 || bytes[0] !== 0xff || bytes[1] !== 0xd8) fail();
    let position = 2;
    while (position + 4 < bytes.length) {
        if (bytes[position++] !== 0xff) fail();
        while (bytes[position] === 0xff) position++;
        if (position + 3 >= bytes.length) fail();
        const marker = bytes[position++];
        if (marker === 0xda || marker === 0xd9) break;
        const length = bytes.readUInt16BE(position);
        if (length < 2 || position + length > bytes.length) fail();
        if ([0xc0, 0xc1, 0xc2].includes(marker)) {
            if (length < 8) fail();
            const height = bytes.readUInt16BE(position + 3), width = bytes.readUInt16BE(position + 5);
            if (!width || !height || width > 256 || height > 256) fail();
            return value;
        }
        position += length;
    }
    fail();
}
