export interface SeededCity {
  id: string;
  name: string;
  searchName: string;
  state: string;
  country: string;
  lat: number;
  lng: number;
}

const RAW_INDIAN_CITIES: Array<[string, string, string, number, number]> = [
  ['bengaluru', 'Bengaluru', 'Karnataka', 12.9716, 77.5946],
  ['mumbai', 'Mumbai', 'Maharashtra', 19.076, 72.8777],
  ['new_delhi', 'New Delhi', 'Delhi', 28.6139, 77.209],
  ['delhi', 'Delhi', 'Delhi', 28.7041, 77.1025],
  ['hyderabad', 'Hyderabad', 'Telangana', 17.385, 78.4867],
  ['chennai', 'Chennai', 'Tamil Nadu', 13.0827, 80.2707],
  ['kolkata', 'Kolkata', 'West Bengal', 22.5726, 88.3639],
  ['pune', 'Pune', 'Maharashtra', 18.5204, 73.8567],
  ['ahmedabad', 'Ahmedabad', 'Gujarat', 23.0225, 72.5714],
  ['jaipur', 'Jaipur', 'Rajasthan', 26.9124, 75.7873],
  ['surat', 'Surat', 'Gujarat', 21.1702, 72.8311],
  ['lucknow', 'Lucknow', 'Uttar Pradesh', 26.8467, 80.9462],
  ['kanpur', 'Kanpur', 'Uttar Pradesh', 26.4499, 80.3319],
  ['nagpur', 'Nagpur', 'Maharashtra', 21.1458, 79.0882],
  ['indore', 'Indore', 'Madhya Pradesh', 22.7196, 75.8577],
  ['thane', 'Thane', 'Maharashtra', 19.2183, 72.9781],
  ['bhopal', 'Bhopal', 'Madhya Pradesh', 23.2599, 77.4126],
  ['visakhapatnam', 'Visakhapatnam', 'Andhra Pradesh', 17.6868, 83.2185],
  ['patna', 'Patna', 'Bihar', 25.5941, 85.1376],
  ['vadodara', 'Vadodara', 'Gujarat', 22.3072, 73.1812],
  ['ghaziabad', 'Ghaziabad', 'Uttar Pradesh', 28.6692, 77.4538],
  ['ludhiana', 'Ludhiana', 'Punjab', 30.901, 75.8573],
  ['agra', 'Agra', 'Uttar Pradesh', 27.1767, 78.0081],
  ['nashik', 'Nashik', 'Maharashtra', 19.9975, 73.7898],
  ['faridabad', 'Faridabad', 'Haryana', 28.4089, 77.3178],
  ['meerut', 'Meerut', 'Uttar Pradesh', 28.9845, 77.7064],
  ['rajkot', 'Rajkot', 'Gujarat', 22.3039, 70.8022],
  ['varanasi', 'Varanasi', 'Uttar Pradesh', 25.3176, 82.9739],
  ['srinagar', 'Srinagar', 'Jammu and Kashmir', 34.0837, 74.7973],
  ['aurangabad', 'Chhatrapati Sambhajinagar', 'Maharashtra', 19.8762, 75.3433],
  ['dhanbad', 'Dhanbad', 'Jharkhand', 23.7957, 86.4304],
  ['amritsar', 'Amritsar', 'Punjab', 31.634, 74.8723],
  ['navi_mumbai', 'Navi Mumbai', 'Maharashtra', 19.033, 73.0297],
  ['prayagraj', 'Prayagraj', 'Uttar Pradesh', 25.4358, 81.8463],
  ['ranchi', 'Ranchi', 'Jharkhand', 23.3441, 85.3096],
  ['howrah', 'Howrah', 'West Bengal', 22.5958, 88.2636],
  ['coimbatore', 'Coimbatore', 'Tamil Nadu', 11.0168, 76.9558],
  ['jabalpur', 'Jabalpur', 'Madhya Pradesh', 23.1815, 79.9864],
  ['gwalior', 'Gwalior', 'Madhya Pradesh', 26.2183, 78.1828],
  ['vijayawada', 'Vijayawada', 'Andhra Pradesh', 16.5062, 80.648],
  ['jodhpur', 'Jodhpur', 'Rajasthan', 26.2389, 73.0243],
  ['madurai', 'Madurai', 'Tamil Nadu', 9.9252, 78.1198],
  ['raipur', 'Raipur', 'Chhattisgarh', 21.2514, 81.6296],
  ['kota', 'Kota', 'Rajasthan', 25.2138, 75.8648],
  ['chandigarh', 'Chandigarh', 'Chandigarh', 30.7333, 76.7794],
  ['guwahati', 'Guwahati', 'Assam', 26.1445, 91.7362],
  ['solapur', 'Solapur', 'Maharashtra', 17.6599, 75.9064],
  ['hubballi', 'Hubballi', 'Karnataka', 15.3647, 75.124],
  ['mysuru', 'Mysuru', 'Karnataka', 12.2958, 76.6394],
  ['tiruchirappalli', 'Tiruchirappalli', 'Tamil Nadu', 10.7905, 78.7047],
  ['bareilly', 'Bareilly', 'Uttar Pradesh', 28.367, 79.4304],
  ['aligarh', 'Aligarh', 'Uttar Pradesh', 27.8974, 78.088],
  ['tiruppur', 'Tiruppur', 'Tamil Nadu', 11.1085, 77.3411],
  ['gurugram', 'Gurugram', 'Haryana', 28.4595, 77.0266],
  ['noida', 'Noida', 'Uttar Pradesh', 28.5355, 77.391],
  ['moradabad', 'Moradabad', 'Uttar Pradesh', 28.8386, 78.7733],
  ['jalandhar', 'Jalandhar', 'Punjab', 31.326, 75.5762],
  ['bhubaneswar', 'Bhubaneswar', 'Odisha', 20.2961, 85.8245],
  ['salem', 'Salem', 'Tamil Nadu', 11.6643, 78.146],
  ['warangal', 'Warangal', 'Telangana', 17.9689, 79.5941],
  ['thiruvananthapuram', 'Thiruvananthapuram', 'Kerala', 8.5241, 76.9366],
  ['kochi', 'Kochi', 'Kerala', 9.9312, 76.2673],
  ['kozhikode', 'Kozhikode', 'Kerala', 11.2588, 75.7804],
  ['mangaluru', 'Mangaluru', 'Karnataka', 12.9141, 74.856],
  ['dehradun', 'Dehradun', 'Uttarakhand', 30.3165, 78.0322],
  ['udaipur', 'Udaipur', 'Rajasthan', 24.5854, 73.7125],
  ['ajmer', 'Ajmer', 'Rajasthan', 26.4499, 74.6399],
  ['bikaner', 'Bikaner', 'Rajasthan', 28.0229, 73.3119],
  ['jamshedpur', 'Jamshedpur', 'Jharkhand', 22.8046, 86.2029],
  ['cuttack', 'Cuttack', 'Odisha', 20.4625, 85.883],
  ['siliguri', 'Siliguri', 'West Bengal', 26.7271, 88.3953],
  ['shimla', 'Shimla', 'Himachal Pradesh', 31.1048, 77.1734],
  ['jammu', 'Jammu', 'Jammu and Kashmir', 32.7266, 74.857],
  ['panaji', 'Panaji', 'Goa', 15.4909, 73.8278],
  ['puducherry', 'Puducherry', 'Puducherry', 11.9416, 79.8083],
  ['gangtok', 'Gangtok', 'Sikkim', 27.3389, 88.6065],
  ['shillong', 'Shillong', 'Meghalaya', 25.5788, 91.8933],
  ['imphal', 'Imphal', 'Manipur', 24.817, 93.9368],
  ['aizawl', 'Aizawl', 'Mizoram', 23.7271, 92.7176],
  ['agartala', 'Agartala', 'Tripura', 23.8315, 91.2868],
  ['itanagar', 'Itanagar', 'Arunachal Pradesh', 27.0844, 93.6053],
  ['kohima', 'Kohima', 'Nagaland', 25.6751, 94.1086],
  ['tirupati', 'Tirupati', 'Andhra Pradesh', 13.6288, 79.4192],
  ['guntur', 'Guntur', 'Andhra Pradesh', 16.3067, 80.4365],
  ['nellore', 'Nellore', 'Andhra Pradesh', 14.4426, 79.9865],
  ['belagavi', 'Belagavi', 'Karnataka', 15.8497, 74.4977],
  ['davanagere', 'Davanagere', 'Karnataka', 14.4644, 75.9218],
  ['kolhapur', 'Kolhapur', 'Maharashtra', 16.705, 74.2433],
  ['amravati', 'Amravati', 'Maharashtra', 20.932, 77.7523],
  ['bhavnagar', 'Bhavnagar', 'Gujarat', 21.7645, 72.1519],
  ['jamnagar', 'Jamnagar', 'Gujarat', 22.4707, 70.0577],
  ['gandhinagar', 'Gandhinagar', 'Gujarat', 23.2156, 72.6369],
  ['ujjain', 'Ujjain', 'Madhya Pradesh', 23.1765, 75.7885],
  ['gorakhpur', 'Gorakhpur', 'Uttar Pradesh', 26.7606, 83.3732],
  ['jhansi', 'Jhansi', 'Uttar Pradesh', 25.4484, 78.5685],
  ['mathura', 'Mathura', 'Uttar Pradesh', 27.4924, 77.6737],
  ['haridwar', 'Haridwar', 'Uttarakhand', 29.9457, 78.1642],
  ['rishikesh', 'Rishikesh', 'Uttarakhand', 30.0869, 78.2676],
  ['thrissur', 'Thrissur', 'Kerala', 10.5276, 76.2144],
  ['kollam', 'Kollam', 'Kerala', 8.8932, 76.6141],
  ['vellore', 'Vellore', 'Tamil Nadu', 12.9165, 79.1325],
  ['erode', 'Erode', 'Tamil Nadu', 11.341, 77.7172],
  ['patiala', 'Patiala', 'Punjab', 30.3398, 76.3869],
  ['rohtak', 'Rohtak', 'Haryana', 28.8955, 76.6066],
  ['panipat', 'Panipat', 'Haryana', 29.3909, 76.9635],
  ['bilaspur', 'Bilaspur', 'Chhattisgarh', 22.0797, 82.1391],
  ['gaya', 'Gaya', 'Bihar', 24.7914, 85.0002],
  ['muzaffarpur', 'Muzaffarpur', 'Bihar', 26.1197, 85.391],
];

const CITY_ALIASES: Record<string, string> = {
  bangalore: 'bengaluru',
  bombay: 'mumbai',
  calcutta: 'kolkata',
  madras: 'chennai',
  gurgaon: 'gurugram',
  trivandrum: 'thiruvananthapuram',
  cochin: 'kochi',
  baroda: 'vadodara',
  mysore: 'mysuru',
  mangalore: 'mangaluru',
  vizag: 'visakhapatnam',
  allahabad: 'prayagraj',
  aurangabad: 'aurangabad',
  pondicherry: 'puducherry',
  hubli: 'hubballi',
  belgaum: 'belagavi',
  trichy: 'tiruchirappalli',
  calicut: 'kozhikode',
  benaras: 'varanasi',
  banaras: 'varanasi',
  poona: 'pune',
};

export const INDIAN_CITIES: SeededCity[] = RAW_INDIAN_CITIES.map(([id, name, state, lat, lng]) => ({
  id,
  name,
  searchName: name.toLowerCase(),
  state,
  country: 'India',
  lat,
  lng,
}));

export function searchSeededIndianCities(rawQuery: string, limit = 8): SeededCity[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const aliasTargetId = Object.entries(CITY_ALIASES).find(([alias]) =>
    alias.startsWith(q)
  )?.[1];

  const prefixMatches: SeededCity[] = [];
  const otherMatches: SeededCity[] = [];
  const seen = new Set<string>();

  if (aliasTargetId) {
    const aliasCity = INDIAN_CITIES.find((c) => c.id === aliasTargetId);
    if (aliasCity) {
      prefixMatches.push(aliasCity);
      seen.add(aliasCity.id);
    }
  }

  for (const city of INDIAN_CITIES) {
    if (seen.has(city.id)) continue;
    const stateLower = city.state.toLowerCase();
    const combined = `${city.searchName}, ${stateLower}`;
    if (city.searchName.startsWith(q)) {
      prefixMatches.push(city);
      seen.add(city.id);
    } else if (
      city.searchName.includes(q) ||
      stateLower.startsWith(q) ||
      combined.includes(q)
    ) {
      otherMatches.push(city);
      seen.add(city.id);
    }
  }

  return [...prefixMatches, ...otherMatches].slice(0, limit);
}
