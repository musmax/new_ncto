/**
 * Known Remita bank codes (bankname → remitacode).
 * Used during tag upload / paidCycle CSV import to set real_beneficiaries.bankCode.
 */
const REMITA_BANK_CODES = [
  { bankname: 'POLARIS BANK PLC', remitacode: '76' },
  { bankname: 'TagPay', remitacode: '515150530' },
  { bankname: 'FetsWallet', remitacode: '511081541' },
  { bankname: 'ZENITH BANK PLC', remitacode: '57' },
  { bankname: 'ACCESS BANK PLC', remitacode: '44' },
  { bankname: 'UBA PLC', remitacode: '33' },
  { bankname: 'FIDELITY BANK PLC', remitacode: '70' },
  { bankname: 'FIRST BANK OF NIGERIA PLC', remitacode: '11' },
  { bankname: 'GUARANTY TRUST BANK PLC', remitacode: '58' },
  { bankname: 'FIRST CITY MONUMENT BANK PLC', remitacode: '214' },
  { bankname: 'ECOBANK NIGERIA PLC', remitacode: '50' },
  { bankname: 'Keystone', remitacode: '82' },
  { bankname: 'UNION BANK OF NIGERIA PLC', remitacode: '32' },
  { bankname: 'UNITY BANK PLC', remitacode: '215' },
  { bankname: 'WEMA BANK PLC', remitacode: '35' },
  { bankname: 'STANBIC IBTC BANK PLC', remitacode: '39' },
  { bankname: 'JAIZ BANK', remitacode: '301' },
  { bankname: 'STANDARD CHARTERED BANK NIGERIA LTD', remitacode: '68' },
  { bankname: 'GLOBUS BANK PCL', remitacode: '103' },
  { bankname: 'HERITAGE BANK PLC', remitacode: '30' },
  { bankname: 'STERLING BANK PLC', remitacode: '232' },
  { bankname: 'PROVIDUS BANK', remitacode: '101' },
  { bankname: 'Kuda', remitacode: '511081461' },
  { bankname: 'Hope Payment Service Bank', remitacode: '515150520' },
  { bankname: 'MINT-FINEX MICROFINANCE BANK', remitacode: '515150460' },
  { bankname: 'Teasy Pay', remitacode: '515150650' },
  { bankname: 'TAJBANK LTD', remitacode: '302' },
  { bankname: 'TITAN TRUST BANK LIMITED', remitacode: '102' },
  { bankname: 'SmartCash PSB', remitacode: '515150690' },
  { bankname: 'FORTIS MICROFINANCE BANK', remitacode: '515150700' },
  { bankname: 'Opay', remitacode: '515150400' },
];

module.exports = { REMITA_BANK_CODES };
