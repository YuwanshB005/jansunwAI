import { useCallback, useEffect, useState } from "react";
import { Users } from "lucide-react";
import PageTitle from "../ui/PageTitle";

const EMPTY = { name: "", email: "", department: "", password: "" };
const MIN_PASSWORD = 10;

async function send(url, method, body) {
  const response = await fetch(url, {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "The request failed.");
  return result;
}

// Staff accounts (all-department administrators only).
const Staff = () => {
  const [staff, setStaff] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    fetch("/api/local/staff", { credentials: "include" })
      .then((response) => (response.ok ? response.json() : Promise.reject(response)))
      .then(setStaff)
      .catch(() => setError("Staff accounts could not be loaded. Reload the page to try again."));
  }, []);

  useEffect(() => {
    load();
    fetch("/api/local/departments")
      .then((response) => (response.ok ? response.json() : []))
      .then(setDepartments)
      .catch(() => setDepartments([]));
  }, [load]);

  const update = (field) => (event) => setForm((previous) => ({ ...previous, [field]: event.target.value }));

  const addStaff = async (event) => {
    event.preventDefault();
    setError(null);
    try {
      await send("/api/local/staff", "POST", form);
      setForm(EMPTY);
      load();
    } catch (failure) {
      setError(failure.message);
    }
  };

  const setActive = async (member, active) => {
    if (!active && !window.confirm(`Deactivate ${member.name}? They will be signed out and unable to log in.`)) return;
    try {
      await send(`/api/local/staff/${member._id}`, "PATCH", { active });
      load();
    } catch (failure) {
      alert(failure.message);
    }
  };

  const resetPassword = async (member) => {
    const password = window.prompt(`New password for ${member.name} (at least ${MIN_PASSWORD} characters):`);
    if (!password) return;
    try {
      await send(`/api/local/staff/${member._id}`, "PATCH", { password });
      alert(`Password updated for ${member.name}.`);
    } catch (failure) {
      alert(failure.message);
    }
  };

  return (
    <div>
      <PageTitle icon={Users} title="Staff" lede="Officer accounts. Each officer sees only their department's grievances; administrators see the Staff and Messages pages too." />

      <section className="card mb-8 p-6" aria-labelledby="add-staff">
        <h2 id="add-staff" className="text-lg font-bold">Add an officer</h2>
        <form onSubmit={addStaff} className="mt-4 grid items-end gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1.2fr_1fr_auto]">
          <div>
            <label htmlFor="staff-name" className="label">Name</label>
            <input id="staff-name" className="field" value={form.name} onChange={update("name")} required maxLength={100} />
          </div>
          <div>
            <label htmlFor="staff-new-email" className="label">Email</label>
            <input id="staff-new-email" className="field" type="email" value={form.email} onChange={update("email")} required />
          </div>
          <div>
            <label htmlFor="staff-new-department" className="label">Department</label>
            <select id="staff-new-department" className="field" value={form.department} onChange={update("department")} required>
              <option value="">Choose</option>
              <option value="all">All departments (administrator)</option>
              {departments.map((department) => (
                <option key={department.key} value={department.key}>{department.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="staff-new-password" className="label">Starting password</label>
            <input id="staff-new-password" className="field" type="password" value={form.password} onChange={update("password")}
              required minLength={MIN_PASSWORD} autoComplete="new-password" aria-describedby="staff-new-password-hint" />
          </div>
          <button type="submit" className="btn btn-primary">Add staff</button>
        </form>
        <p id="staff-new-password-hint" className="mt-2 text-sub" style={{ fontSize: "0.9rem" }}>
          Passwords need at least {MIN_PASSWORD} characters. Share it with the officer privately.
        </p>
        {error && <p role="alert" className="alert alert-error mt-4">{error}</p>}
      </section>

      <div className="overflow-x-auto rounded-lg border border-line bg-white">
        <table className="table">
          <thead>
            <tr>
              {["Name", "Email", "Department", "Status", "Actions"].map((header) => <th key={header} scope="col">{header}</th>)}
            </tr>
          </thead>
          <tbody>
            {staff.map((member) => (
              <tr key={member._id}>
                <td className="font-semibold">{member.name}</td>
                <td>{member.email}</td>
                <td>{member.departmentName}</td>
                <td>
                  <span className={`inline-block rounded px-2 py-0.5 font-semibold ${member.active ? "bg-ok-wash text-ok" : "bg-idle-wash text-idle"}`}
                    style={{ fontSize: "0.88rem" }}>
                    {member.active ? "Active" : "Deactivated"}
                  </span>
                </td>
                <td>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setActive(member, !member.active)}
                      className={`btn py-1.5 ${member.active ? "btn-danger" : "btn-outline"}`}>
                      {member.active ? "Deactivate" : "Activate"}
                    </button>
                    <button type="button" onClick={() => resetPassword(member)} className="btn btn-ghost py-1.5">Reset password</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Staff;
