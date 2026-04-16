/**
 * 生成 UUID v7
 * 根据 RFC 9562 标准，趋势递增，使用当前时间戳（48位，毫秒精度）和随机数生成
 * @returns 符合 UUID v7 格式的字符串
 */
export function newUUIDv7(withDash: boolean = false): string {
    // 1. 获取当前时间戳（自 1970-01-01 00:00:00 UTC 以来的毫秒数）
    const timestamp = Date.now(); // 48位 Unix 时间戳（毫秒）

    // 2. 生成 80 位的密码学安全随机数 (80 bits)
    const randomBytes = new Uint8Array(10);
    crypto.getRandomValues(randomBytes);

    // 3. 构建 UUID 的 Most Significant Bits (MSB, 高位 64 位)
    //    将时间戳左移 16 位，然后与随机数的前两个字节（16位）组合，形成 64 位 MSB
    let msb = (BigInt(timestamp) << 16n) |
        (BigInt(randomBytes[0]!) << 8n) |
        BigInt(randomBytes[1]!);

    // 4. 构建 UUID 的 Least Significant Bits (LSB, 低位 64 位)
    //    使用随机数的后 8 个字节（64位）
    let lsb = 0n;
    for (let i = 2; i < 10; i++) {
        lsb = (lsb << 8n) | BigInt(randomBytes[i]!);
    }

    // 5. 设置版本号 (Version 7) 和变体号 (Variant 1)
    //    版本号：设置 MSB 的第 12-15 位为 0b0111 (7)
    msb = (msb & 0xFFFFFFFFFFFF0FFFn) | 0x0000000000007000n;
    //    变体号：设置 LSB 的最高两位为 0b10 (RFC 变体)
    lsb = (lsb & 0x3FFFFFFFFFFFFFFFn) | 0x8000000000000000n;

    // 6. 将 128 位数据格式化为标准的 UUID 字符串表示形式 (8-4-4-4-12)
    //    将 128 位数据转换为十六进制字符串，并插入连字符
    const msbHex = msb.toString(16).padStart(16, '0');
    const lsbHex = lsb.toString(16).padStart(16, '0');

    if (withDash) {
        return (
            msbHex.substring(0, 8) +
            '-' +
            msbHex.substring(8, 12) +
            '-' +
            msbHex.substring(12, 16) +
            '-' +
            lsbHex.substring(0, 4) +
            '-' +
            lsbHex.substring(4, 16)
        );
    }

    return (
        msbHex.substring(0, 8) +
        msbHex.substring(8, 12) +
        msbHex.substring(12, 16) +
        lsbHex.substring(0, 4) +
        lsbHex.substring(4, 16)
    );
}

/**
 * 生成一个短 ID, 不是绝对唯一，也不趋势递增，但在短时间内冲突概率极低。
 * @returns 短 ID
 */
export function newShortId(): string {
    return newSecureId();
}


/**
 * 生成一个安全的 ID, 长度为 num
 * @param num 长度
 * @returns 安全 ID
 */
export function newSecureId(num: number = 8) {
    const randomBytes = new Uint8Array(num);
    crypto.getRandomValues(randomBytes);
    return Array.from(randomBytes)
        .map(b => b.toString(16).padStart(2, "0"))
        .join("");
}