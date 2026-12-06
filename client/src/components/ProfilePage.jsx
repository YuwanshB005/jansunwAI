import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { AlertCircle, UserPen } from "lucide-react";
import PageHeader from "../ui/PageHeader";
import { useSession } from "../app/session";

const GENDERS = ["Male", "Female", "Transgender"];
const EMPTY = { name: "", gender: "", state: "", district: "", pincode: "", address: "", mobile: "" };

const ProfilePage = () => {
  const navigate = useNavigate();
  const { user, refresh } = useSession();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  // Start from the saved profile so a save never blanks anything.
  useEffect(() => {
    let active = true;
    fetch("/api/local/user/username", { credentials: "include" })
      .then((response) => (response.ok ? response.json() : Promise.reject(response)))
      .then((user) => {
        if (!active) return;
        setForm({
          name: user.name || "",
          gender: user.gender || "",
          state: user.state || "",
          district: user.city || "",
          pincode: user.pincode ? String(user.pincode) : "",
          address: user.address || "",
          mobile: user.phone ? String(user.phone) : "",
        });
      })
      .catch(() => { if (active) setError("Your profile could not be loaded. Log in again."); });
    return () => { active = false; };
  }, []);

  const update = (field) => (event) => setForm((previous) => ({ ...previous, [field]: event.target.value }));

  async function handleSaveProfile(event) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const response = await fetch("/api/local/user/profileUpdate", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (response.status === 200) {
        await refresh();
        toast.success("Profile saved.");
        navigate("/account/details");
      } else {
        const result = await response.json().catch(() => ({}));
        setError(result.message || "Your profile could not be saved. Check the details and try again.");
      }
    } catch {
      setError("Could not reach the server. Try again in a moment.");
    } finally {
      setSaving(false);
    }
  }

  const input = (id, label, props = {}) => (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} name={id} value={form[id]} onChange={update(id)} className="field" {...props} />
    </div>
  );

  return (
    <div className="max-w-3xl">
      <PageHeader icon={UserPen} title="Edit profile" lede="Keep your contact details and address up to date." />
      <form className="card space-y-6 p-6 sm:p-8" onSubmit={handleSaveProfile}>
        {user?.demo && <p className="alert alert-info">This is the shared demo account, so its profile can&apos;t be changed. Sign up to try editing your own.</p>}
        {error && <p role="alert" className="alert alert-error"><AlertCircle size={18} className="mt-0.5 flex-none text-bad" aria-hidden />{error}</p>}
        <div className="grid gap-5 sm:grid-cols-2">
          {input("name", "Full name", { required: true, autoComplete: "name" })}
          <div>
            <label htmlFor="gender" className="label">Gender</label>
            <select id="gender" name="gender" value={form.gender} onChange={update("gender")} className="field" required>
              <option value="" disabled>Choose</option>
              {GENDERS.map((gender) => <option key={gender} value={gender}>{gender}</option>)}
            </select>
          </div>
        </div>
        {input("mobile", "Mobile number", { type: "tel", required: true, pattern: "\\+?[0-9]{7,15}", title: "Digits only" })}
        {input("address", "House, street and area", { required: true, autoComplete: "street-address" })}
        <div className="grid gap-5 sm:grid-cols-3">
          {input("district", "City or district", { required: true })}
          {input("state", "State", { required: true })}
          {input("pincode", "Pincode", { inputMode: "numeric", pattern: "[0-9]{6}", maxLength: 6, title: "6 digits" })}
        </div>
        <div className="flex justify-end gap-3 border-t border-line pt-6">
          <button type="button" className="btn btn-outline" onClick={() => navigate("/account/details")}>Cancel</button>
          <button type="submit" disabled={saving || user?.demo} className="btn btn-primary">{saving ? "Saving…" : "Save profile"}</button>
        </div>
      </form>
    </div>
  );
};

export default ProfilePage;
