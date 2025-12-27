/* eslint-disable no-console */
const { sequelize } = require('../config/database');
const { createBeneficiary } = require('../services/beneficiary.service');

const SURNAMES = ['Doe', 'Okafor', 'Bello', 'Adeyemi', 'Ibrahim', 'Okoro', 'Danladi', 'Ogunleye', 'Mohammed', 'Johnson'];
const FIRST_NAMES = ['John', 'Mary', 'Ahmed', 'Grace', 'Tunde', 'Chioma', 'Peter', 'Halima', 'Emeka', 'Aisha'];
const OTHER_NAMES = ['Michael', 'Olumide', 'Oluwaseun', 'Ifeanyi', 'Abiola', 'Chinedu', 'Adebayo', 'Ismail', 'Nkechi', 'Omolara'];
const RELATIONSHIPS = ['self', 'spouse', 'child', 'parent', 'sibling', 'relative'];
const BANKS = ['GTBank', 'Access Bank', 'Zenith Bank', 'FirstBank', 'UBA', 'Fidelity Bank'];
const STATES = ['Lagos', 'Ogun', 'Abuja', 'Kano', 'Rivers', 'Enugu'];
const CITIES_BY_STATE = {
  Lagos: ['Ikeja', 'Agege', 'Surulere', 'Yaba'],
  Ogun: ['Abeokuta', 'Ota', 'Ijebu Ode'],
  Abuja: ['Wuse', 'Garki', 'Maitama'],
  Kano: ['Fagge', 'Nasarawa', 'Tarauni'],
  Rivers: ['Port Harcourt', 'Obio-Akpor'],
  Enugu: ['Enugu', 'Nsukka'],
};

const randomItem = (arr) => arr[Math.floor(Math.random() * arr.length)];

const randomPhone = () => {
  // Simple NG-style number starting with 080/081/090
  const prefixes = ['080', '081', '090', '070'];
  let num = randomItem(prefixes);
  for (let i = 0; i < 8; i += 1) {
    num += Math.floor(Math.random() * 10);
  }
  return num;
};

const random11Digits = (usedSet) => {
  while (true) {
    let val = '';
    for (let i = 0; i < 11; i += 1) {
      val += Math.floor(Math.random() * 10);
    }
    if (!usedSet.has(val)) {
      usedSet.add(val);
      return val;
    }
  }
};

const randomDob = () => {
  const startYear = 1960;
  const endYear = 2005;
  const year = Math.floor(Math.random() * (endYear - startYear + 1)) + startYear;
  const month = Math.floor(Math.random() * 12) + 1;
  const day = Math.floor(Math.random() * 28) + 1;
  const mm = month.toString().padStart(2, '0');
  const dd = day.toString().padStart(2, '0');
  return `${year}-${mm}-${dd}`;
};

async function seedBeneficiaries(count = 50) {
  const usedNin = new Set();
  const usedBvn = new Set();

  try {
    await sequelize.authenticate();
    console.log('Database connection established.');

    for (let i = 0; i < count; i += 1) {
      const surname = randomItem(SURNAMES);
      const firstName = randomItem(FIRST_NAMES);
      const otherName = Math.random() < 0.5 ? randomItem(OTHER_NAMES) : null;
      const sex = Math.random() < 0.5 ? 'male' : 'female';
      const relationship = randomItem(RELATIONSHIPS);
      const nidhh = `NIDHH${Math.floor(Math.random() * 1000000)
        .toString()
        .padStart(6, '0')}`;
      const nin = random11Digits(usedNin);
      const bvn = random11Digits(usedBvn);
      const telephoneNo = randomPhone();
      const bankName = randomItem(BANKS);
      const accountName = `${firstName} ${surname}`;
      const accountNo = Math.floor(Math.random() * 10000000000)
        .toString()
        .padStart(10, '0');
      const dob = randomDob();

      const stateOfOrigin = randomItem(STATES);
      const cityOfOrigin = randomItem(CITIES_BY_STATE[stateOfOrigin]);
      const stateOfResidence = randomItem(STATES);
      const cityOfResidence = randomItem(CITIES_BY_STATE[stateOfResidence]);

      const address = `${Math.floor(Math.random() * 200) + 1} Example Street, ${cityOfResidence}, ${stateOfResidence}`;

      const body = {
        surname,
        firstName,
        otherName,
        address,
        dob,
        fullName: undefined, // will be auto-built in service
        sex,
        relationship,
        nidhh,
        nin,
        bvn,
        telephoneNo,
        bankName,
        accountName,
        accountNo,
        stateOfOrigin,
        cityOfOrigin,
        stateOfResidence,
        cityOfResidence,
      };

      // Reuse the service logic so User + Beneficiary stay consistent
      const beneficiary = await createBeneficiary(body);
      console.log(`Created beneficiary #${i + 1}: ${beneficiary.fullName || `${firstName} ${surname}`}`);
    }

    console.log(`Seeding ${count} beneficiaries completed.`);
    process.exit(0);
  } catch (err) {
    console.error('Error seeding beneficiaries:', err);
    process.exit(1);
  }
}

seedBeneficiaries(50);


