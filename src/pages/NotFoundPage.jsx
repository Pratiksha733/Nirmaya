import EmptyState from '../components/EmptyState';

function NotFoundPage() {
  return (
    <section className="section">
      <div className="container">
        <EmptyState
          title="Page not found"
          description="The clinic page you are looking for does not exist or has been moved."
          actionLabel="Back to Home"
          actionTo="/"
        />
      </div>
    </section>
  );
}

export default NotFoundPage;
