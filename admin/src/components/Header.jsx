// The logged-in staff member and the department they are reviewing.
const Header = ({ staff }) => {
  return (
    <header className="flex justify-between items-center bg-white p-6 shadow">
      <div>
        <h1 className="text-2xl font-bold">{staff.departmentName}</h1>
        <p className="text-gray-600">{staff.name}</p>
      </div>
      <div className="flex items-center space-x-4">
        <img
          src="/assets/image.png"
          alt="profile"
          className="w-20 h-15 rounded-full"
        />
        <span>{staff.email}</span>
      </div>
    </header>
  );
};

export default Header;
