import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import AuthLayout from "../app/AuthLayout";

const SignupForm = () => {
  const [formData, setFormData] = useState({
    name: "",
    gender: "",
    address: "",
    state: "",
    city: "",
    phone: "",
    email: "",
    password: "",
    pincode: ""
  });

  const stateLists = {
    "Andhra Pradesh": ["Visakhapatnam", "Vijayawada", "Guntur", "Tirupati", "Rajahmundry", "Kakinada", "Anantapur", "Nellore", "Kadapa", "Chittoor"],
    "Arunachal Pradesh": ["Itanagar", "Tawang", "Ziro", "Pasighat", "Bomdila", "Roing", "Tezu", "Along", "Seppa", "Changlang"],
    "Assam": ["Guwahati", "Dibrugarh", "Jorhat", "Silchar", "Tezpur", "Tinsukia", "Nagaon", "Diphu", "Bongaigaon", "Sivasagar"],
    "Bihar": ["Patna", "Gaya", "Muzaffarpur", "Bhagalpur", "Darbhanga", "Begusarai", "Purnia", "Samastipur", "Ara", "Chhapra"],
    "Chhattisgarh": ["Raipur", "Bhilai", "Bilaspur", "Korba", "Durg", "Jagdalpur", "Rajnandgaon", "Raigarh", "Ambikapur", "Dhamtari"],
    "Goa": ["Panaji", "Margao", "Vasco da Gama", "Mapusa", "Ponda", "Calangute", "Bicholim", "Canacona", "Curchorem", "Sanguem"],
    "Gujarat": ["Ahmedabad", "Surat", "Vadodara", "Rajkot", "Gandhinagar", "Jamnagar", "Bhavnagar", "Anand", "Junagadh", "Bhuj"],
    "Haryana": ["Gurugram", "Faridabad", "Panipat", "Ambala", "Karnal", "Rohtak", "Hisar", "Yamunanagar", "Sonipat", "Panchkula"],
    "Himachal Pradesh": ["Shimla", "Manali", "Dharamshala", "Kullu", "Solan", "Mandi", "Chamba", "Bilaspur", "Hamirpur", "Una"],
    "Jharkhand": ["Ranchi", "Jamshedpur", "Dhanbad", "Bokaro", "Hazaribagh", "Deoghar", "Giridih", "Ramgarh", "Palamu", "Dumka"],
    "Karnataka": ["Bengaluru", "Mysuru", "Hubballi", "Mangaluru", "Belagavi", "Shivamogga", "Davanagere", "Ballari", "Tumakuru", "Udupi"],
    "Kerala": ["Thiruvananthapuram", "Kochi", "Kozhikode", "Thrissur", "Alappuzha", "Palakkad", "Kollam", "Kannur", "Kottayam", "Malappuram"],
    "Madhya Pradesh": ["Bhopal", "Indore", "Gwalior", "Jabalpur", "Ujjain", "Ratlam", "Rewa", "Sagar", "Satna", "Chhindwara"],
    "Maharashtra": ["Mumbai", "Pune", "Nagpur", "Nashik", "Aurangabad", "Thane", "Solapur", "Kolhapur", "Amravati", "Navi Mumbai"],
    "Manipur": ["Imphal", "Bishnupur", "Thoubal", "Churachandpur", "Ukhrul", "Tamenglong", "Senapati", "Kakching", "Jiribam", "Moreh"],
    "Meghalaya": ["Shillong", "Tura", "Nongpoh", "Baghmara", "Jowai", "Williamnagar", "Resubelpara", "Mairang", "Nongstoin", "Khliehriat"],
    "Mizoram": ["Aizawl", "Lunglei", "Champhai", "Serchhip", "Kolasib", "Lawngtlai", "Saiha", "Mamit", "Bairabi", "Saitual"],
    "Nagaland": ["Kohima", "Dimapur", "Mokokchung", "Tuensang", "Mon", "Wokha", "Zunheboto", "Phek", "Kiphire", "Longleng"],
    "Odisha": ["Bhubaneswar", "Cuttack", "Rourkela", "Sambalpur", "Berhampur", "Puri", "Balasore", "Bhadrak", "Angul", "Jeypore"],
    "Punjab": ["Ludhiana", "Amritsar", "Jalandhar", "Patiala", "Bathinda", "Mohali", "Pathankot", "Hoshiarpur", "Moga", "Ferozepur"],
    "Rajasthan": ["Jaipur", "Jodhpur", "Udaipur", "Kota", "Bikaner", "Ajmer", "Alwar", "Bharatpur", "Sikar", "Chittorgarh"],
    "Sikkim": ["Gangtok", "Namchi", "Mangan", "Gyalshing", "Pelling", "Rangpo", "Jorethang", "Ravangla", "Lachen", "Lachung"],
    "Tamil Nadu": ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem", "Vellore", "Tirunelveli", "Erode", "Thoothukudi", "Dindigul"],
    "Telangana": ["Hyderabad", "Warangal", "Nizamabad", "Khammam", "Karimnagar", "Mahbubnagar", "Siddipet", "Ramagundam", "Mancherial", "Adilabad"],
    "Tripura": ["Agartala", "Udaipur", "Kailashahar", "Dharmanagar", "Ambassa", "Belonia", "Kamalpur", "Sonamura", "Khowai", "Bishalgarh"],
    "Uttar Pradesh": ["Lucknow", "Kanpur", "Agra", "Varanasi", "Prayagraj", "Meerut", "Ghaziabad", "Gorakhpur", "Bareilly", "Aligarh"],
    "Uttarakhand": ["Dehradun", "Haridwar", "Nainital", "Almora", "Rishikesh", "Mussoorie", "Pithoragarh", "Rudrapur", "Haldwani", "Tehri"],
    "West Bengal": ["Kolkata", "Howrah", "Durgapur", "Asansol", "Siliguri", "Malda", "Kharagpur", "Bardhaman", "Midnapore", "Berhampore"],
    "Delhi": ["New Delhi", "Connaught Place", "Chandni Chowk", "Saket", "Karol Bagh", "Rohini", "Dwarka", "Lajpat Nagar", "Hauz Khas", "Janakpuri"]
  };
  

  const States = Object.keys(stateLists);
  const [list, setList] = useState([]);

  const handleStateChange = (event) => {
    const newState = event.target.value;
    setList(stateLists[newState] || []);
    // The city list changes with the state, so the old city no longer applies.
    setFormData((previous) => ({ ...previous, city: "" }));
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
  };

  const navigate = useNavigate();
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);

  async function handleSignup(e) {
    e.preventDefault();
    setStatus(null);
    setBusy(true);
    try {
      const response = await fetch("/api/local/user/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      if (response.status === 200) {
        navigate("/login");
        return;
      }
      const result = await response.json().catch(() => ({}));
      setStatus(result.message || "Your account could not be created. Check the details and try again.");
    } catch {
      setStatus("Could not reach the server. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  const field = (name, label, props = {}, hint) => (
    <div>
      <label htmlFor={`signup-${name}`} className="label">{label}</label>
      {hint && <span id={`signup-${name}-hint`} className="hint">{hint}</span>}
      <input id={`signup-${name}`} name={name} value={formData[name]} onChange={handleChange} className="field" required
        aria-describedby={hint ? `signup-${name}-hint` : undefined} {...props} />
    </div>
  );

  return (
    <AuthLayout title="Create your account" lede="Departments use these details to contact you about your grievances."
      footer={<>Already have an account? <Link to="/login" className="font-semibold">Log in</Link></>}>
      {status && <p role="alert" className="alert alert-error mb-6"><AlertCircle size={18} className="mt-0.5 flex-none text-bad" aria-hidden />{status}</p>}
      <form className="space-y-5" onSubmit={handleSignup}>
        {field("name", "Full name", { autoComplete: "name" })}
        <fieldset>
          <legend className="label">Gender</legend>
          <div className="grid grid-cols-3 gap-2">
            {["Male", "Female", "Transgender"].map((gender) => (
              <label key={gender} className={`flex cursor-pointer items-center justify-center rounded-lg border px-3 py-2.5 font-medium transition-colors ${formData.gender === gender
                ? "border-peacock bg-peacock-wash text-peacock-dark" : "border-line-strong hover:bg-canvas"}`} style={{ fontSize: "0.92rem" }}>
                <input type="radio" name="gender" value={gender} checked={formData.gender === gender} onChange={handleChange} className="sr-only" required />
                {gender}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-5 sm:grid-cols-2">
          {field("email", "Email address", { type: "email", autoComplete: "email" })}
          {field("phone", "Mobile number", { type: "tel", autoComplete: "tel", inputMode: "tel" })}
        </div>
        {field("address", "House, street and area", { autoComplete: "street-address" })}
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="signup-state" className="label">State</label>
            <select id="signup-state" name="state" value={formData.state} className="field" required
              onChange={(e) => { handleChange(e); handleStateChange(e); }}>
              <option value="">Choose a state</option>
              {States.map((state) => <option key={state} value={state}>{state}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="signup-city" className="label">City</label>
            <select id="signup-city" name="city" value={formData.city} onChange={handleChange} className="field" required disabled={!list.length}>
              <option value="">{list.length ? "Choose a city" : "Choose a state first"}</option>
              {list.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {field("pincode", "Pincode", { inputMode: "numeric", pattern: "[0-9]{6}", maxLength: 6, title: "6 digits" })}
          {field("password", "Password", { type: "password", autoComplete: "new-password" }, "At least 8 characters.")}
        </div>
        <button type="submit" className="btn btn-primary w-full py-3" disabled={busy}>{busy ? "Creating your account…" : "Create account"}</button>
      </form>
    </AuthLayout>
  );
};

export default SignupForm;
