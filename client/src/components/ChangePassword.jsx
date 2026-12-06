import { useState } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound } from "lucide-react";
import PageHeader from "../ui/PageHeader";
import { useSession } from "../app/session";

const MIN_PASSWORD = 8;

function PasswordField({ id, label, hint, value, onChange, visible, onToggle, autoComplete }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      {hint && <span id={`${id}-hint`} className="hint">{hint}</span>}
      <div className="relative">
        <input id={id} type={visible ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)}
          className="field pr-12" autoComplete={autoComplete} aria-describedby={hint ? `${id}-hint` : undefined} required />
        <button type="button" onClick={onToggle} className="absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer rounded-md p-2 text-sub hover:bg-canvas hover:text-text"
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}>
          {visible ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
        </button>
      </div>
    </div>
  );
}

const ChangePassword = () => {
  const { user } = useSession();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [visible, setVisible] = useState({ current: false, new: false, confirm: false });
  const [errorMessage, setErrorMessage] = useState(null);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  const toggle = (field) => setVisible((previous) => ({ ...previous, [field]: !previous[field] }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setDone(false);
    if (newPassword.length < MIN_PASSWORD) {
      setErrorMessage(`The new password must be at least ${MIN_PASSWORD} characters.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage("The new passwords do not match.");
      return;
    }
    setErrorMessage(null);
    setSaving(true);
    try {
      const response = await fetch("/api/local/user/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErrorMessage(result.message || "Your password could not be changed. Try again.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setDone(true);
    } catch {
      setErrorMessage("Could not reach the server. Try again in a moment.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-xl">
      <PageHeader icon={KeyRound} title="Change password" lede="Use at least 8 characters. You stay logged in after changing it." />
      <form onSubmit={handleSubmit} className="card space-y-5 p-6 sm:p-8">
        {user?.demo && <p className="alert alert-info">This is the shared demo account, so its password can&apos;t be changed. Sign up to try it on your own account.</p>}
        {errorMessage && <p role="alert" className="alert alert-error"><AlertCircle size={18} className="mt-0.5 flex-none text-bad" aria-hidden />{errorMessage}</p>}
        {done && <p role="status" className="alert alert-success"><CheckCircle2 size={18} className="mt-0.5 flex-none text-ok" aria-hidden />Password changed. Use the new one next time you log in.</p>}
        <PasswordField id="current-password" label="Current password" value={currentPassword} onChange={setCurrentPassword}
          visible={visible.current} onToggle={() => toggle("current")} autoComplete="current-password" />
        <PasswordField id="new-password" label="New password" hint={`At least ${MIN_PASSWORD} characters.`} value={newPassword}
          onChange={setNewPassword} visible={visible.new} onToggle={() => toggle("new")} autoComplete="new-password" />
        <PasswordField id="confirm-password" label="Confirm new password" value={confirmPassword} onChange={setConfirmPassword}
          visible={visible.confirm} onToggle={() => toggle("confirm")} autoComplete="new-password" />
        <div className="flex justify-end border-t border-line pt-5">
          <button type="submit" disabled={saving || user?.demo} className="btn btn-primary">{saving ? "Changing password…" : "Change password"}</button>
        </div>
      </form>
    </div>
  );
};

export default ChangePassword;
