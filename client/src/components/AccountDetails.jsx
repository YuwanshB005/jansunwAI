import { Link } from "react-router-dom";
import { IdCard, Pencil } from "lucide-react";
import PageHeader from "../ui/PageHeader";
import Avatar from "../ui/Avatar";
import { useSession } from "../app/session";

function Section({ title, rows }) {
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-6 py-4">
        <h2 className="font-bold">{title}</h2>
        <Link to="/account/profile" className="btn btn-ghost py-1.5"><Pencil size={15} aria-hidden /> Change</Link>
      </div>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-1 border-b border-line px-6 py-3.5 last:border-b-0 sm:grid-cols-[200px_1fr]">
            <dt className="text-sub">{label}</dt>
            <dd className={value ? "font-medium" : "text-sub"}>{value || "Not given"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// The citizen's details as departments see them.
const AccountDetails = () => {
  const { user } = useSession();
  if (!user) return null;
  return (
    <div className="max-w-3xl">
      <PageHeader icon={IdCard} title="Account details" lede="What departments see when they read your grievances." />
      <div className="card mb-5 flex items-center gap-4 p-5">
        <Avatar name={user.name} className="h-14 w-14 text-lg" />
        <div>
          <p className="text-lg font-bold">{user.name}</p>
          <p className="text-sub">{user.email}</p>
        </div>
      </div>
      <div className="space-y-5">
        <Section title="Personal details" rows={[["Name", user.name], ["Gender", user.gender], ["Mobile number", user.phone ? String(user.phone) : ""], ["Email address", user.email]]} />
        <Section title="Address" rows={[["Address", user.address], ["City or district", user.city], ["State", user.state], ["Pincode", user.pincode ? String(user.pincode) : ""]]} />
      </div>
    </div>
  );
};

export default AccountDetails;
