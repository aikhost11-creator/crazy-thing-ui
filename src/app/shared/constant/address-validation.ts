export function validateAddressLines(line1: string, line2: string) {
    return {
        line1: line1.trim().length < 14 ? 'Main address must be at least 14 characters.' : '',
        line2: line2.trim().length < 5 ? 'Address line 2 must be at least 5 characters.' : '',
    };
}
