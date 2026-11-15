import { Flag, Plus } from 'lucide-react';
import { useStore } from '../store';
import { Empty } from '../components/ui';
import { GoalCard } from '../components/GoalCard';

export function Goals() {
  const { data, openEditor } = useStore();
  const active = data.goals.filter((g) => !g.completed_at);
  const done = data.goals.filter((g) => g.completed_at).sort((a, b) => b.completed_at! - a.completed_at!);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Metas</h1>
          <p>Ligue atividades a uma meta. Quando a última for concluída, você ganha um bônus de XP.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => openEditor({ kind: 'goal' })}>
          <Plus size={16} />
          Nova meta
        </button>
      </header>

      {active.length ? (
        <div className="grid-cards" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
          {active.map((goal) => (
            <GoalCard key={goal.id} goal={goal} />
          ))}
        </div>
      ) : (
        <div className="list">
          <Empty
            icon={<Flag size={22} />}
            title={done.length ? 'Nenhuma meta em andamento' : 'Defina sua primeira meta'}
            text='Ex.: "30 aulas de conversação" em Inglês ou "48 treinos" na Academia. Cada atividade ligada a ela conta um passo.'
            action={
              <button type="button" className="btn btn-primary" onClick={() => openEditor({ kind: 'goal' })}>
                <Plus size={16} />
                Criar meta
              </button>
            }
          />
        </div>
      )}

      {done.length > 0 && (
        <section className="section" style={{ marginTop: 36 }}>
          <div className="section-head">
            <h2>Concluídas</h2>
            <span className="n">{done.length}</span>
          </div>
          <div className="grid-cards" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
            {done.map((goal) => (
              <GoalCard key={goal.id} goal={goal} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
