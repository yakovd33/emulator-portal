import type { ToolId } from './tool-pages';

type Details = { steps: string[]; notes: string[] };

export const toolDetails: Record<ToolId, Details> = {
    'hmac-generator': {
        steps: ['Choose SHA-256 or SHA-512 and enter a key and message as UTF-8 text or hex bytes.', 'Copy the resulting tag or compare it with a known hexadecimal tag.'],
        notes: ['The same key, algorithm and message bytes are required on both sides. Text inputs preserve whitespace but normalize line endings to LF.', 'HMAC is a message authentication code, not encryption. Use a securely generated secret and compare tags using a constant-time check in your application.']
    },
    'jwt-decoder': {
        steps: ['Paste a three-part compact JWT to decode its header and payload.', 'Inspect the JSON and any numeric time claims, but verify the token separately before trusting it.'],
        notes: ['This tool does not verify signatures, expiration, issuer, audience or authorization. Decoded values are untrusted.', 'A JWT is usually encoded, not encrypted. Avoid pasting production tokens into tools you do not trust; encrypted five-part JWE tokens are not supported.']
    },
    'uuid-generator': {
        steps: ['Select a UUID version or ULID and generate an identifier using secure browser randomness.', 'Paste an identifier into the inspector to see its type and embedded timestamp when present.'],
        notes: ['UUID v1 here uses a random multicast node rather than a real MAC address; its timestamp is still visible.', 'UUID v7 and ULID reveal creation time and are not guaranteed monotonic within the same millisecond. Identifiers are not authorization secrets.']
    },
    'password-hash': {
        steps: ['Choose bcrypt or PBKDF2, enter a test password, and configure the work factor and salt as applicable.', 'Generate a bcrypt hash or derive a PBKDF2 key, then use the comparison mode to check a candidate.'],
        notes: ['Avoid entering real passwords. Bcrypt accepts at most 72 UTF-8 bytes here; longer inputs are rejected rather than silently truncated.', 'Use a fresh random salt and tune work factors for your deployment. PBKDF2 needs HTTPS or localhost Web Crypto; this tool does not create an authentication system.']
    },
    'classical-ciphers': {
        steps: ['Choose a cipher and direction, then enter text and the relevant shift or key.', 'Swap direction to carry the result back. XOR encryption outputs hexadecimal bytes, and decoding expects hexadecimal UTF-8 bytes.'],
        notes: ['Caesar, ROT13, Vigenère and repeating-key XOR are educational and do not provide modern security.', 'Vigenère advances its key only for ASCII letters. Nonletters are left unchanged; XOR repeats UTF-8 key bytes and rejects invalid UTF-8 plaintext.']
    },
    'password-entropy': {
        steps: ['Enter a test value, select the character pool actually used by its random generator, and set an assumed offline guessing rate.', 'Read the modeled search space and average exhaustive-search time, not a guarantee of resistance to attacks.'],
        notes: ['The estimate assumes independent uniform selection from the chosen pool. Human-chosen words, patterns, reuse and leaked passwords can be guessed much sooner.', 'Guessing rates depend on the attacker and password-hashing scheme. Avoid entering real passwords; non-ASCII characters are outside this model.']
    },
    'crc8': {
        steps: ['Choose MAXIM-DOW or AUTOSAR, then enter UTF-8 text or hexadecimal bytes.', 'Compare the CRC against the expected numeric value and check the displayed parameters.'],
        notes: ['MAXIM-DOW uses poly 31, init 00 and reflection; AUTOSAR uses poly 2F, init FF and final XOR FF.', 'CRC detects accidental errors but is not a cryptographic integrity check. Different CRC-8 variants are not interchangeable.']
    },
    'crc16-modbus': {
        steps: ['Enter the Modbus message bytes without the CRC, typically as hexadecimal.', 'Append the displayed low-byte-first pair to form the RTU frame.'],
        notes: ['The numeric CRC for 123456789 is 4B37, but its Modbus wire order is 37 4B.', 'Do not include the existing CRC bytes when calculating a new checksum for a message. The tool does not validate Modbus frame structure.']
    },
    'crc16-ccitt': {
        steps: ['Choose XMODEM or CCITT-FALSE and enter the message bytes.', 'Compare the result with your protocol’s expected variant and byte order.'],
        notes: ['The name “CRC-CCITT” is ambiguous: XMODEM, CCITT-FALSE and other variants use different parameters.', 'Both shown variants use polynomial 1021, no reflection and no final XOR, but their initial values differ.']
    },
    'crc32': {
        steps: ['Enter the exact bytes as UTF-8 text or hexadecimal.', 'Compare the calculated CRC-32 with the expected numeric value; use the byte order required by your format.'],
        notes: ['CRC-32/ISO-HDLC is also called CRC-32/IEEE or ZIP CRC-32. CRC-32C uses a different polynomial and is not calculated on this page.', 'CRC-32 is designed for accidental error detection, not for preventing deliberate tampering.']
    },
    'crc-custom': {
        steps: ['Enter the width, polynomial, initial register and final XOR, then set the input and output reflection flags.', 'Enter text or hex bytes and test the result against a known check value for your protocol.'],
        notes: ['Polynomial, init and XOR are hexadecimal and must fit the width. The polynomial is in normal MSB-first form with the implicit x^width term omitted, even for reflected algorithms.', 'This is a direct, non-augmented CRC model. Input reflection reverses bits within each byte; output reflection reverses the register before the final XOR.']
    },
    'luhn': {
        steps: ['Choose whether to check a complete number or generate the check digit from a number without it.', 'Enter digits; spaces and hyphens are ignored. In generate mode, send the result to the checker if desired.'],
        notes: ['A valid Luhn checksum does not mean an account, card or IMEI is genuine or active. This tool does not validate issuer or length rules.', 'Avoid entering real payment-card numbers. The tool runs locally and is for checksum inspection, not payment processing.']
    },
    'md5-hash': {
        steps: ['Enter text or choose a file to hash its exact bytes.', 'Optionally paste a known 32-character MD5 digest to compare it.'],
        notes: ['MD5 has practical collision attacks. Do not rely on it for security-sensitive integrity or signatures; prefer SHA-256 when available.', 'A plain fast hash is not suitable for password storage. Text is encoded as UTF-8 without normalization.']
    },
    'sha1-hash': {
        steps: ['Enter UTF-8 text or select a local file.', 'Optionally compare the result with a 40-character expected digest.'],
        notes: ['SHA-1 has practical collision attacks and should not be used for new security-sensitive signatures or integrity schemes.', 'A plain fast hash is not suitable for password storage. Whitespace, line endings and Unicode normalization change the input bytes.']
    },
    'sha256-hash': {
        steps: ['Enter text or choose a file; the result updates for the exact bytes selected.', 'Paste a trusted 64-character SHA-256 value to check whether it matches.'],
        notes: ['A matching digest is useful only if the expected value comes from a trusted source; a hash alone does not authenticate its publisher.', 'SHA-256 is fast and is not appropriate for password storage; use a dedicated password-hashing scheme instead.']
    },
    'sha512-hash': {
        steps: ['Choose SHA-384 or SHA-512, then enter text or select a file.', 'Compare the complete digest, not a prefix, with a value from a trusted source.'],
        notes: ['SHA-384 produces 96 hex characters and SHA-512 produces 128. They use different initial states.', 'Text is UTF-8 with no normalization. Neither algorithm is a password-storage scheme by itself.']
    },
    'sha3-hash': {
        steps: ['Select the exact SHA-3 or Keccak variant and digest size required by your application.', 'Enter text or select a file, then compare the entire hexadecimal digest.'],
        notes: ['SHA3-256 and Keccak-256 are not interchangeable. For example, Ethereum uses Keccak-256 rather than standardized SHA3-256.', 'A digest does not prove who supplied a file. Obtain reference checksums through a trusted channel.']
    },
    'blake2-hash': {
        steps: ['Choose BLAKE2b-512 or BLAKE2s-256 and enter text or select a file.', 'Compare against a reference produced with the same algorithm and output length.'],
        notes: ['These are unkeyed, full-length hashes; keyed BLAKE2 and custom digest lengths are not provided here.', 'A shorter BLAKE2 digest is not generally a prefix of the full-length digest because output length is an algorithm parameter.']
    },
    'ripemd160-hash': {
        steps: ['Enter text or select a file to calculate its RIPEMD-160 digest.', 'Compare all 40 hexadecimal characters with the expected value.'],
        notes: ['RIPEMD-160 is a legacy 160-bit algorithm. Prefer a modern 256-bit hash for new designs unless compatibility requires it.', 'This tool computes RIPEMD-160 alone, not Bitcoin HASH160, Base58Check or an address.']
    },
    'file-checksum': {
        steps: ['Choose SHA-256 or MD5 to match the publisher’s checksum, then drop or select one file.', 'Paste the complete expected hexadecimal value and check the match status after hashing finishes.'],
        notes: ['Get the expected digest from a trusted source. A match does not establish authenticity if an attacker can replace both file and checksum.', 'MD5 has practical collision attacks; use SHA-256 when available. Files are read in chunks locally and are not uploaded.']
    },
    'seven-segment': {
        steps: ['Enter hexadecimal digits to generate one byte per digit.', 'Choose output polarity and the optional decimal point, then copy the C array or individual bytes.'],
        notes: ['The generator assigns bit 0 to a, bit 1 to b, through bit 6 to g; bit 7 is the decimal point.', 'Active-low output inverts all eight bits. Wiring and driver ICs may use a different mapping; verify your datasheet. Include <stdint.h> for the C array.']
    },
    'alphanumeric-display': {
        steps: ['Choose a 14- or 16-segment layout and click segments to draw a glyph.', 'Use the labeled bit mapping and copy the mask for your firmware.'],
        notes: ['The diagram is a logical layout, not a standardized pinout. Match the displayed bit positions to your hardware.', 'Many displays have a separate decimal point which is not included in this mask. Include <stdint.h> for the C value.']
    },
    'dot-matrix': {
        steps: ['Choose the matrix dimensions and click cells to draw a glyph.', 'Choose row or column scanning, bit order and polarity; copy the generated bytes.'],
        notes: ['A 5×7 row uses only five bits and a column uses seven; unused high bits remain zero.', 'Display wiring, multiplexing and driver bit order vary. Adjust the settings to match your device. Include <stdint.h> for the C array.']
    },
    'monochrome-bitmap': {
        steps: ['Select an image stored on your device, then adjust dimensions and threshold.', 'Check the preview and copy either XBM or SSD1306 page-order C bytes.'],
        notes: ['Images are processed locally and fitted inside the chosen dimensions with white padding.', 'XBM is row-major with leftmost pixel at bit 0; SSD1306 bytes are vertical pages with the top pixel at bit 0. Check your display library’s expected format and include <stdint.h> for the C array.']
    },
    'unicode-inspector': {
        steps: ['Enter text to inspect each Unicode scalar value separately.', 'Compare the UTF-8 bytes and UTF-16 code units; supplementary characters use a surrogate pair.'],
        notes: ['A visible glyph can contain multiple code points, for example a letter plus a combining mark.', 'UTF-16 units are shown as numeric values, not serialized little- or big-endian bytes.']
    },
    'base64': {
        steps: ['Choose encode or decode and enter text or Base64.', 'For binary data, select a local file to encode or download decoded bytes as a file.'],
        notes: ['Text uses UTF-8. Decoded binary that is not valid UTF-8 can still be downloaded.', 'Base64 is not encryption. It adds approximately one third to the original byte count. Files stay on your device.']
    },
    'base32-base58': {
        steps: ['Choose Base32 or Base58 and enter text to encode.', 'Swap direction to decode an encoded value back into UTF-8 text.'],
        notes: ['Base32 follows RFC 4648 and requires uppercase canonical padding where needed.', 'Base58 uses the Bitcoin alphabet but does not add or verify a Base58Check checksum. IPFS formats may additionally require multibase prefixes or other structure.']
    },
    'html-entities': {
        steps: ['Choose encode to escape markup-sensitive characters or decode to expand character references.', 'Copy the result into the appropriate text context.'],
        notes: ['The decoder recognizes HTML5 named and numeric references with a terminating semicolon; unknown references remain unchanged.', 'Encoding text is not an HTML sanitizer, and attribute, URL and script contexts have different safety requirements.']
    },
    'escape-sequences': {
        steps: ['Select UTF-8 byte escapes or UTF-16 unit escapes and encode text.', 'Swap direction to decode supported escapes; consecutive hex bytes are decoded together as UTF-8.'],
        notes: ['UTF-8 \\x escapes are bytes: a non-ASCII character can require several of them.', 'Decoding accepts \\xNN, \\uNNNN, \\u{...}, \\\\, \\n, \\r and \\t. Invalid UTF-8 and unpaired surrogate units are rejected; the input is never executed as code.']
    },
    'video-bandwidth': {
        steps: ['Enter active width, height, frame rate and bits per pixel.', 'Use the Gbit/s figure for the raw active-pixel rate or MB/s for data throughput.'],
        notes: ['For RGB with 8 bits per channel, use 24 bits per pixel; for RGB565 use 16.', 'Blanking intervals, chroma subsampling, compression, transport encoding and protocol overhead are excluded. Link bandwidth can be higher or lower depending on the format.']
    },
    'camera-storage': {
        steps: ['Enter camera count and the average bitrate per camera, then choose daily recording hours.', 'Enter target days and usable disk capacity to compare required storage and estimated retention.'],
        notes: ['Use measured average bitrate for variable-bitrate streams. Motion, resolution and codec settings can change the real rate.', 'Capacity is decimal TB and should already exclude RAID, filesystem and reserved space. Overhead and retention policies are not modeled.']
    },
    'octal-converter': {
        steps: ['Enter an octal integer using digits 0 through 7.', 'Read the binary, hexadecimal and decimal results; use Copy to reuse any result.'],
        notes: ['For manual conversion, replace each octal digit with three binary bits: 7 = 111 and 5 = 101.', 'The tool converts integer values, not fixed-width machine representations; leading zeros are removed.']
    },
    'bcd-converter': {
        steps: ['Choose decimal-to-BCD or BCD-to-decimal.', 'For decoding, enter four bits per digit; spaces between groups are optional.'],
        notes: ['BCD 0001 0010 represents the decimal digits 12, not the binary integer 18.', 'Patterns 1010–1111 are invalid in 8421 BCD; leading decimal zeros are preserved.']
    },
    'excess-3-aiken': {
        steps: ['Select Excess-3 or Aiken, then choose an encoding direction.', 'Enter decimal digits or complete four-bit groups, and swap to check a round trip.'],
        notes: ['Excess-3 encodes decimal 0 as 0011; Aiken encodes it as 0000.', 'Only the ten valid patterns for the chosen code are accepted when decoding.']
    },
    'gray-code': {
        steps: ['Choose binary-to-Gray or Gray-to-binary and enter a bit string.', 'The output retains the input width, including leading zeros.'],
        notes: ['For binary 1101, the first Gray bit is 1; adjacent binary XORs give the remaining bits 011.', 'Gray code is useful for position encoders, but a single bit change does not itself guarantee error correction.']
    },
    'ascii-converter': {
        steps: ['Enter ASCII text to see both hexadecimal and eight-bit binary codes.', 'Expand the reference table to look up all 128 ASCII values, including control characters.'],
        notes: ['ASCII code 20 hex is a space; 0A hex is a line feed.', 'Characters outside ASCII, such as é, need an encoding like UTF-8 and are not accepted here.']
    },
    'url-encoder': {
        steps: ['Choose encode or decode and enter one path segment or query value.', 'Copy the result into the appropriate part of your URL; do not encode the URL separators with the value.'],
        notes: ['A space becomes %20 and an ampersand in a value becomes %26.', 'This is component encoding, not HTML form encoding: + remains a literal plus on decoding.']
    },
    'rgb565-converter': {
        steps: ['Choose a direction and enter a six-digit RGB888 color or four-digit RGB565 value.', 'Use the picker in RGB888 mode and compare the expanded color with the original.'],
        notes: ['RGB565 stores red in bits 15–11, green in bits 10–5 and blue in bits 4–0.', 'Converting 8-bit channels to 5/6 bits loses precision. The shown value is a numeric word; byte order depends on your display protocol.']
    },
    'hex-dump': {
        steps: ['Paste hexadecimal byte pairs with or without spaces, commas or 0x prefixes.', 'Copy the offset-based dump for inspection or the C array for source code.'],
        notes: ['Each dump line covers up to 16 bytes; the left column is the hexadecimal byte offset.', 'The ASCII column replaces nonprintable bytes with dots. Include <stdint.h> before using uint8_t in C.']
    },
    'data-size': {
        steps: ['Enter an amount and select the source and destination units.', 'Use Swap units to carry the result back in the opposite direction.'],
        notes: ['1 byte = 8 bits; 1 KB = 1,000 bytes but 1 KiB = 1,024 bytes.', 'An ellipsis indicates a truncated result. A fractional bit is a mathematical conversion, not necessarily a storable amount.']
    },
    'data-rate': {
        steps: ['Enter the rate, then select the units on both sides.', 'Compare decimal network rates with byte-based or binary-prefix rates using Swap units.'],
        notes: ['100 Mbps is 12.5 MB/s, not 100 MB/s: divide by eight to convert bits to bytes.', 'Actual throughput can be lower because the tool does not account for protocol overhead or network conditions.']
    },
    'arbitrary-base': {
        steps: ['Select the source and target bases, then enter an integer.', 'For a manual conversion, divide by the target base repeatedly and read the remainders in reverse order.'],
        notes: ['The digit order is 0–9, A–Z, a–z. In base 62, A = 10 and a = 36.', 'Bases 2–36 accept either letter case; bases above 36 distinguish uppercase and lowercase. Fractions and prefixes are not supported.']
    },
    'twos-complement': {
        steps: ['Choose a width and operation, then enter two signed decimal operands within that width’s range.', 'Compare the mathematical result shown on overflow with the wrapped binary and signed results.'],
        notes: ['The signed range for n bits is −2ⁿ⁻¹ through 2ⁿ⁻¹−1; for 8 bits it is −128 through 127.', 'Signed overflow and an unsigned carry are different conditions. This tool reports signed overflow only.']
    },
    'ones-complement': {
        steps: ['Select a width and enter a signed decimal integer.', 'For a negative value, invert the positive bit pattern for one’s complement; set the sign bit for sign-magnitude.'],
        notes: ['Both formats have positive and negative zero. Enter -0 to display negative zero explicitly.', 'For n bits their integer range is −(2ⁿ⁻¹−1) through +(2ⁿ⁻¹−1), unlike two’s complement.']
    },
    'parity-bit': {
        steps: ['Select even or odd parity and enter a bit string; the tool appends the calculated parity bit.', 'For XOR LRC, select that method and enter hexadecimal byte pairs instead.'],
        notes: ['A parity bit detects an odd number of bit errors but cannot locate or correct them.', 'XOR LRC is an even longitudinal parity byte. Some protocols use a different LRC definition; check the protocol before using it.']
    },
    'rgb888-converter': {
        steps: ['Enter a six-digit RGB color or choose one with the color picker.', 'Copy the RGB, HSL or CMYK representation and compare the displayed swatch.'],
        notes: ['HSL hue is in degrees; saturation and lightness are percentages. Achromatic colors have hue 0 by convention here.', 'The CMYK values are an unprofiled approximation. Printer inks and color profiles can produce different results.']
    },
    'capacitor-code': {
        steps: ['Read the first two marking digits as a number and the third as the power of ten.', 'Multiply to get picofarads; divide by 1,000 for nF or 1,000,000 for µF.'],
        notes: ['For 472, 47 × 10² = 4,700 pF = 4.7 nF.', 'This tool supports only multiplier digits 0–6. Letter-coded values, tolerance and voltage markings require the manufacturer’s documentation.']
    },
    'resistor-network': {
        steps: ['Convert every resistance to ohms and enter the values separated by commas or spaces.', 'Use the series result for a single chain or the parallel result for branches sharing the same two nodes.'],
        notes: ['For two resistors, Rparallel = R₁R₂ / (R₁ + R₂); the result is below either individual resistance.', 'Values are ideal and rounded to eight significant digits; component tolerance, power and temperature effects are not included.']
    },
    'capacitor-network': {
        steps: ['Convert each capacitance to nF and enter the values separated by commas or spaces.', 'Use the parallel sum for capacitors sharing two nodes, or the reciprocal result for a series chain.'],
        notes: ['1 µF = 1,000 nF. For two equal capacitors in series, the equivalent is half of one.', 'The result assumes ideal capacitors. Voltage ratings, polarity, leakage and tolerances are not calculated.']
    },
    'rc-filter': {
        steps: ['Enter resistance in ohms and capacitance in nanofarads.', 'Calculate τ = RC in seconds, then f꜀ = 1 / (2πτ); the tool displays τ in microseconds.'],
        notes: ['The same ideal cutoff applies to first-order low-pass and high-pass RC arrangements; their response directions differ.', 'Loading, source resistance, component tolerances and parasitics can shift the actual cutoff. Results are rounded to eight significant digits.']
    },
    'led-resistor': {
        steps: ['Enter the supply voltage, LED forward voltage and desired current from the LED’s specifications.', 'Calculate the ideal resistance and dissipation, then choose an appropriate standard resistor and power rating.'],
        notes: ['A higher resistor value reduces current. Account for supply and LED forward-voltage variation rather than relying only on nominal values.', 'Use the LED datasheet’s current limits and choose a resistor power rating with suitable margin. This is a single-LED ideal DC calculation.']
    },
    'rl-filter': {
        steps: ['Enter the circuit resistance in ohms and inductance in millihenries.', 'Convert mH to H, then calculate f꜀ = R / (2πL) and τ = L / R.'],
        notes: ['For a series RL circuit, the resistor voltage is low-pass and the inductor voltage is high-pass.', 'The calculation assumes an ideal inductor and the resistance supplied. Winding resistance, source impedance and loading change the real response. Results use eight significant digits.']
    },
    'lc-resonance': {
        steps: ['Enter inductance in microhenries and capacitance in nanofarads.', 'Convert to henries and farads, multiply LC, then evaluate 1 / (2π√LC).'],
        notes: ['For 10 µH and 100 nF, √LC = 1 µs, so f₀ is about 159 kHz.', 'The result ignores losses, parasitic capacitance and inductor self-resonance. Real component tolerances can shift the measured frequency.']
    },
    'timer-astable': {
        steps: ['Enter R1 and R2 in ohms and the timing capacitor in nanofarads.', 'Add the high and low times to find the period, then divide one by the period to find frequency.'],
        notes: ['The standard two-resistor circuit has a duty cycle above 50%; diode-modified circuits use different equations.', 'The estimate assumes ideal 1/3 and 2/3 supply thresholds. Check the specific 555 datasheet for allowable component values, supply and output limits.']
    },
    'timer-monostable': {
        steps: ['Enter the timing resistance in ohms and capacitance in nanofarads.', 'Multiply R and C in SI units, then multiply by ln(3) to estimate the pulse duration.'],
        notes: ['The common shortcut 1.1RC is an approximation to ln(3)RC.', 'Trigger behavior, capacitor leakage and tolerances affect real timing. Check the device datasheet for its operating conditions.']
    },
    'opamp-gain': {
        steps: ['Choose inverting or non-inverting and enter Rf and the input/ground resistor in ohms.', 'Use the signed V/V gain for output polarity; the decibel result describes gain magnitude.'],
        notes: ['For an inverting circuit, R is the input resistor. For a non-inverting circuit, R connects the feedback node to the reference/ground.', 'The result assumes an ideal op-amp and valid negative feedback. Supply rails, gain-bandwidth, output current and common-mode limits are not modeled.']
    },
    'adc-resolution': {
        steps: ['Select the resolution and enter the full-scale input span in volts.', 'Divide the span by 2ᴺ for one LSB; half that size gives the ideal rounding error bound.'],
        notes: ['A 10-bit converter has codes 0 through 1023, but the ideal bin width uses 1024 intervals.', 'The ±½ LSB bound assumes ideal rounding away from saturation. Noise, offset, reference error, nonlinearity and actual converter transfer functions are not included.']
    },
    'dac-output': {
        steps: ['Select the bit width, enter an unsigned decimal code and supply the positive reference voltage.', 'Compute code / 2ᴺ, then multiply by Vref to obtain the ideal output.'],
        notes: ['At code 2ᴺ − 1 the ideal output is Vref − one LSB, not exactly Vref.', 'This model assumes an unloaded unipolar output. Ladder loading, resistor mismatch, amplifier polarity and device-specific transfer functions are not included.']
    },
    'nyquist-aliasing': {
        steps: ['Enter the sinusoid frequency and sample rate in hertz.', 'Reduce the signal frequency modulo the sample rate; reflect the remainder around fs/2 if it lies above Nyquist.'],
        notes: ['A signal at exactly fs/2 is a boundary case whose sampled phase can be ambiguous; sampling strictly above twice the highest frequency avoids this boundary.', 'The output is a folded frequency, not proof the original signal was band-limited. Use an appropriate analog anti-alias filter before sampling.']
    },
    'dbm-converter': {
        steps: ['Enter power in dBm and the resistive load in ohms.', 'Convert dBm to watts, then apply Vrms = √(watts × ohms).'],
        notes: ['0 dBm is 1 mW; adding 10 dB multiplies power by 10.', 'The voltage calculation assumes power is dissipated in the specified real resistance. It does not model complex impedance, mismatch or peak-to-peak voltage.']
    },
    'battery-life': {
        steps: ['Enter nominal capacity in mAh and the average current in mA.', 'Choose an assumed usable-capacity percentage to account for practical losses, then calculate capacity / current × that fraction.'],
        notes: ['Use average current, including sleep and active periods, rather than only the peak load.', 'This is a rough constant-load estimate. Battery chemistry, age, temperature, discharge rate and regulator efficiency can change the actual runtime; avoid counting the same loss twice.']
    }
};
