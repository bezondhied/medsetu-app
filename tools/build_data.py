"""Generates supabase/seed.sql and js/demo-data.js from one source, so the live
database and the offline demo always carry the same catalogue."""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

CAT_HI = {'Fever and pain': 'बुखार और दर्द', 'Allergy': 'एलर्जी', 'Antibiotics': 'एंटीबायोटिक', 'Diabetes care': 'डायबिटीज़ देखभाल',
          'Heart and BP': 'हृदय और बीपी', 'Stomach care': 'पेट की देखभाल', 'Cold and cough': 'सर्दी-खांसी', 'Vitamins': 'विटामिन',
          'Skin care': 'त्वचा की देखभाल', 'Devices': 'उपकरण', 'Personal care': 'व्यक्तिगत देखभाल', 'Ayurveda': 'आयुर्वेद'}
# id, name, name_hi, category, pack, pack_hi, salt, mrp, discount, icon, colour, rx/kind, stock
P = [
 ('p1','Paracetamol 650 mg tablet','पैरासिटामोल 650 mg टैबलेट','Fever and pain','Strip of 15 tablets','15 टैबलेट की स्ट्रिप','Paracetamol (650mg)',34,.18,'strip','#09a696','',120),
 ('p2','Cetirizine 10 mg tablet','सेटिरिज़िन 10 mg टैबलेट','Allergy','Strip of 10 tablets','10 टैबलेट की स्ट्रिप','Cetirizine (10mg)',22,.15,'strip','#e07a5f','',90),
 ('p3','Azithromycin 500 mg tablet','एज़िथ्रोमाइसिन 500 mg टैबलेट','Antibiotics','Strip of 3 tablets','3 टैबलेट की स्ट्रिप','Azithromycin (500mg)',119,.2,'strip','#3d9970','rx',40),
 ('p4','Amoxicillin + Clavulanic acid 625 mg','एमोक्सिसिलिन + क्लैवुलैनिक एसिड 625 mg','Antibiotics','Strip of 10 tablets','10 टैबलेट की स्ट्रिप','Amoxicillin (500mg) + Clavulanic acid (125mg)',204,.22,'strip','#7b61ff','rx',35),
 ('p5','Metformin 500 mg SR tablet','मेटफॉर्मिन 500 mg SR टैबलेट','Diabetes care','Strip of 15 tablets','15 टैबलेट की स्ट्रिप','Metformin (500mg)',45,.25,'strip','#f2a541','rx',150),
 ('p6','Glimepiride 2 mg tablet','ग्लिमेपिराइड 2 mg टैबलेट','Diabetes care','Strip of 10 tablets','10 टैबलेट की स्ट्रिप','Glimepiride (2mg)',96,.2,'strip','#c44569','rx',60),
 ('p7','Telmisartan 40 mg tablet','टेल्मिसार्टन 40 mg टैबलेट','Heart and BP','Strip of 15 tablets','15 टैबलेट की स्ट्रिप','Telmisartan (40mg)',118,.24,'strip','#2a9d8f','rx',80),
 ('p8','Atorvastatin 10 mg tablet','एटोरवास्टेटिन 10 mg टैबलेट','Heart and BP','Strip of 15 tablets','15 टैबलेट की स्ट्रिप','Atorvastatin (10mg)',132,.22,'strip','#e76f51','rx',8),
 ('p9','Pantoprazole 40 mg tablet','पैंटोप्राज़ोल 40 mg टैबलेट','Stomach care','Strip of 15 tablets','15 टैबलेट की स्ट्रिप','Pantoprazole (40mg)',155,.2,'strip','#457b9d','rx',55),
 ('p10','Antacid oral suspension, mint','एंटासिड सिरप, पुदीना','Stomach care','Bottle of 170 ml','170 ml की बोतल','Magaldrate + Simethicone',128,.12,'bottle','#4fb3e8','',45),
 ('p11','Cough syrup, sugar free','कफ़ सिरप, शुगर फ्री','Cold and cough','Bottle of 100 ml','100 ml की बोतल','Dextromethorphan + Chlorpheniramine',115,.1,'bottle','#b5838d','',70),
 ('p12','ORS electrolyte drink, orange','ओआरएस इलेक्ट्रोलाइट ड्रिंक, संतरा','Fever and pain','Pack of 4 × 200 ml','4 × 200 ml का पैक','Oral rehydration salts',160,.08,'bottle','#f4a261','',140),
 ('p13','Vitamin D3 60,000 IU capsule','विटामिन D3 60,000 IU कैप्सूल','Vitamins','Strip of 4 capsules','4 कैप्सूल की स्ट्रिप','Cholecalciferol (60000 IU)',138,.18,'strip','#e9c46a','',65),
 ('p14','Multivitamin with zinc, 60 tabs','मल्टीविटामिन ज़िंक के साथ, 60 टैबलेट','Vitamins','Bottle of 60 tablets','60 टैबलेट की बोतल','Multivitamin + Multimineral',499,.3,'bottle','#ff7a1a','',30),
 ('p15','Antiseptic cream','एंटीसेप्टिक क्रीम','Skin care','Tube of 20 g','20 g की ट्यूब','Povidone iodine (5%)',95,.1,'tube','#a44a3f','',45),
 ('p16','Sunscreen gel SPF 50','सनस्क्रीन जेल SPF 50','Skin care','Tube of 50 g','50 g की ट्यूब','Zinc oxide + Octinoxate',549,.25,'tube','#ffb703','',20),
 ('p17','Digital thermometer','डिजिटल थर्मामीटर','Devices','1 unit','1 यूनिट','',299,.35,'box','#577590','',15),
 ('p18','Blood glucose test strips','ब्लड ग्लूकोज़ टेस्ट स्ट्रिप','Devices','Box of 50 strips','50 स्ट्रिप का डिब्बा','',1199,.3,'box','#43aa8b','',12),
 ('p19','BP monitor, upper arm','बीपी मॉनिटर (बांह वाला)','Devices','1 unit','1 यूनिट','',2399,.4,'box','#277da1','',6),
 ('p20','Hand sanitizer 500 ml','हैंड सैनिटाइज़र 500 ml','Personal care','Bottle of 500 ml','500 ml की बोतल','Ethyl alcohol (70%)',250,.3,'bottle','#90be6d','',100),
 ('p21','Ashwagandha 500 mg capsules','अश्वगंधा 500 mg कैप्सूल','Ayurveda','Bottle of 60 capsules','60 कैप्सूल की बोतल','Withania somnifera extract',399,.25,'bottle','#8d6e63','ayur',30),
 ('p22','Chyawanprash, 1 kg','च्यवनप्राश, 1 kg','Ayurveda','Jar of 1 kg','1 kg का जार','Amla and 40 herbs',425,.15,'box','#6d4c41','ayur',18),
 ('p23','Giloy tablets','गिलोय टैबलेट','Ayurveda','Bottle of 60 tablets','60 टैबलेट की बोतल','Tinospora cordifolia',220,.2,'bottle','#558b2f','ayur',40),
 ('p24','Triphala churna','त्रिफला चूर्ण','Ayurveda','Pack of 100 g','100 g का पैक','Amla, Haritaki, Bibhitaki',110,.1,'box','#a1887f','ayur',50),
 ('p25','Tulsi drops','तुलसी ड्रॉप्स','Ayurveda','Bottle of 30 ml','30 ml की बोतल','Ocimum sanctum extract',180,.2,'drop','#2e7d32','ayur',22),
]
LABS = [
 ('l1','Complete blood count (CBC)','संपूर्ण रक्त गणना (CBC)','Most booked','28 parameters',['Haemoglobin','RBC, WBC, platelets','ESR'],450,299),
 ('l2','Thyroid profile (T3, T4, TSH)','थायरॉइड प्रोफ़ाइल (T3, T4, TSH)','Hormones','3 parameters',['Total T3','Total T4','TSH ultrasensitive'],700,399),
 ('l3','HbA1c and fasting sugar','HbA1c और फास्टिंग शुगर','Diabetes','2 tests',['Glycated haemoglobin','Fasting blood glucose'],900,549),
 ('l4','Lipid profile','लिपिड प्रोफ़ाइल','Heart','8 parameters',['Total cholesterol','HDL, LDL, VLDL','Triglycerides'],800,449),
 ('l5','Full body checkup, essential','फुल बॉडी चेकअप, एसेंशियल','Package','72 parameters',['CBC, lipid, liver, kidney','Thyroid, HbA1c','Vitamin D and B12'],4200,1499),
 ('l6','Vitamin D (25-OH)','विटामिन D (25-OH)','Vitamins','1 parameter',['25-hydroxy vitamin D'],1400,699)]
DOCS = [
 ('d1','Dr. Ananya Rao','General physician','सामान्य चिकित्सक','MBBS, MD','12 yrs','Hindi, English',299,'#0f273e'),
 ('d2','Dr. Vikram Sethi','Dermatologist','त्वचा रोग विशेषज्ञ','MBBS, MD (Dermatology)','9 yrs','Hindi, English',449,'#c44569'),
 ('d3','Dr. Priya Nair','Gynaecologist','स्त्री रोग विशेषज्ञ','MBBS, MS (OBG)','15 yrs','English, Hindi',499,'#7b61ff'),
 ('d4','Dr. Arjun Mehta','Paediatrician','बाल रोग विशेषज्ञ','MBBS, DCH','10 yrs','Hindi, English',399,'#2a9d8f'),
 ('d5','Dr. Sana Qureshi','Psychiatrist','मनोचिकित्सक','MBBS, MD (Psychiatry)','8 yrs','Hindi, Urdu, English',599,'#e76f51'),
 ('d6','Dr. Rahul Banerjee','Cardiologist','हृदय रोग विशेषज्ञ','MBBS, MD, DM (Cardiology)','18 yrs','Hindi, English',799,'#457b9d'),
 ('d7','Dr. Kavya Iyer','General physician','सामान्य चिकित्सक','MBBS','6 yrs','Hindi, English',249,'#f2a541'),
 ('d8','Dr. Manoj Kulkarni','Orthopaedic','हड्डी रोग विशेषज्ञ','MBBS, MS (Ortho)','14 yrs','Hindi, English',549,'#3d9970')]
AREAS = [('211','Prayagraj'),('212','Prayagraj / Kaushambi / Fatehpur'),('221','Varanasi'),('222','Jaunpur'),('230','Pratapgarh'),('231','Mirzapur')]
COUPONS = [('SETU20',.2,150,299,'20% off up to ₹150 on orders above ₹299'),('HEALTH10',.1,500,0,'10% off up to ₹500')]
CHEM = [('C10101','Shri Ram Medical Store','Phulpur','Prayagraj',150000,'Active'),('C10102','Gupta Pharmacy','Handia','Prayagraj',100000,'Active'),
        ('C10103','Jan Seva Medicals','Soraon','Prayagraj',100000,'Active'),('C10104','Ganga Medical Hall','Naini','Prayagraj',200000,'Active'),
        ('C10105','Maa Vindhya Medicos','Vindhyachal','Mirzapur',120000,'Active'),('C10106','Kaushambi Aushadhi Kendra','Manjhanpur','Kaushambi',80000,'Onboarding')]
SUPPLY = [('C10101',186000),('C10102',92000),('C10103',74000),('C10104',211000),('C10105',58000)]

q = lambda s: "'" + str(s).replace("'", "''") + "'"
products = [dict(id=a[0], name=a[1], name_hi=a[2], category=a[3], category_hi=CAT_HI[a[3]], pack=a[4], pack_hi=a[5], salt=a[6], mrp=a[7],
                 price=round(a[7]*(1-a[8])), rx=a[11]=='rx', kind='ayur' if a[11]=='ayur' else 'med', icon=a[9], color=a[10], stock=a[12]) for a in P]
labs = [dict(id=a[0], name=a[1], name_hi=a[2], tag=a[3], params=a[4], includes=a[5], mrp=a[6], price=a[7]) for a in LABS]
docs = [dict(id=a[0], name=a[1], specialty=a[2], specialty_hi=a[3], quals=a[4], experience=a[5], languages=a[6], fee=a[7], color=a[8]) for a in DOCS]

sql = ['-- MedSetu seed data (generated by tools/build_data.py)', 'begin;']
for p in products:
    sql.append(f"insert into products (id,name,name_hi,category,category_hi,pack,pack_hi,salt,mrp,price,rx,kind,icon,color,stock) values ({q(p['id'])},{q(p['name'])},{q(p['name_hi'])},{q(p['category'])},{q(p['category_hi'])},{q(p['pack'])},{q(p['pack_hi'])},{q(p['salt'])},{p['mrp']},{p['price']},{str(p['rx']).lower()},{q(p['kind'])},{q(p['icon'])},{q(p['color'])},{p['stock']}) on conflict (id) do nothing;")
for l in labs:
    arr = 'array[' + ','.join(q(x) for x in l['includes']) + ']'
    sql.append(f"insert into lab_tests (id,name,name_hi,tag,params,includes,mrp,price) values ({q(l['id'])},{q(l['name'])},{q(l['name_hi'])},{q(l['tag'])},{q(l['params'])},{arr},{l['mrp']},{l['price']}) on conflict (id) do nothing;")
for d in docs:
    sql.append(f"insert into doctors (id,name,specialty,specialty_hi,quals,experience,languages,fee,color) values ({q(d['id'])},{q(d['name'])},{q(d['specialty'])},{q(d['specialty_hi'])},{q(d['quals'])},{q(d['experience'])},{q(d['languages'])},{d['fee']},{q(d['color'])}) on conflict (id) do nothing;")
for a in AREAS: sql.append(f"insert into service_areas values ({q(a[0])},{q(a[1])}) on conflict (prefix) do nothing;")
for c in COUPONS: sql.append(f"insert into coupons (code,pct,max_off,min_order,label) values ({q(c[0])},{c[1]},{c[2]},{c[3]},{q(c[4])}) on conflict (code) do nothing;")
for c in CHEM: sql.append(f"insert into chemists (id,name,village,district,credit_limit,status) values ({q(c[0])},{q(c[1])},{q(c[2])},{q(c[3])},{c[4]},{q(c[5])}) on conflict (id) do nothing;")
for c, amt in SUPPLY: sql.append(f"insert into chemist_supplies (chemist_id, amount, note) select {q(c)},{amt},'Opening month' where not exists (select 1 from chemist_supplies where chemist_id={q(c)});")
sql.append("-- First admin login. CHANGE THIS PASSWORD after first sign-in (see README).")
sql.append("insert into staff (name,email,role,password_hash) values ('MedSetu Admin','admin@medsetu.in','admin',extensions.crypt('MedSetu@2026', extensions.gen_salt('bf'))) on conflict (email) do nothing;")
sql.append("insert into staff (name,email,role,password_hash) values ('Duty Pharmacist','pharmacist@medsetu.in','pharmacist',extensions.crypt('Pharma@2026', extensions.gen_salt('bf'))) on conflict (email) do nothing;")
sql.append('commit;')
open(os.path.join(ROOT, 'supabase', 'seed.sql'), 'w').write('\n'.join(sql) + '\n')

demo = dict(products=products, labs=labs, doctors=docs, areas=[dict(prefix=a, district=b) for a, b in AREAS],
            coupons=[dict(code=c[0], pct=c[1], max_off=c[2], min_order=c[3], label=c[4]) for c in COUPONS],
            chemists=[dict(id=c[0], name=c[1], village=c[2], district=c[3], credit_limit=c[4], status=c[5], month_purchases=dict(SUPPLY).get(c[0], 0)) for c in CHEM])
open(os.path.join(ROOT, 'js', 'demo-data.js'), 'w').write('/* Generated by tools/build_data.py: offline demo catalogue, same as supabase/seed.sql */\nwindow.MS_DEMO = ' + json.dumps(demo, ensure_ascii=False) + ';\n')
print('seed.sql and demo-data.js written:', len(products), 'products')
