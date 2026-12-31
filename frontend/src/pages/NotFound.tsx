import { Link } from "react-router-dom";

const NotFound = () => (
  <div className="flex min-h-screen items-center justify-center bg-background p-6 text-center">
    <div>
      <h1 className="mb-2 text-2xl font-bold">There's no page here</h1>
      <Link to="/" className="font-semibold text-primary-text underline underline-offset-2">
        Go to the overview
      </Link>
    </div>
  </div>
);

export default NotFound;
