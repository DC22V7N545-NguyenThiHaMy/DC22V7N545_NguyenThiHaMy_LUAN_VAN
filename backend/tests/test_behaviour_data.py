import random
from sqlalchemy import select, func
from app.core.database import SessionLocal
from app.models import Interaction, User
from app.services.demo.expansion import expand_behaviour, simulate_shoppers

def test_behaviour_simulation_is_reproducible_and_follows_taste():
    items=[{'id':i,'audience':'Nữ' if i<20 else 'Nam','category':i%4,'color':['Đen','Trắng'][i%2],'usage':'Casual','price':500000} for i in range(40)]
    first=simulate_shoppers(items,30,random.Random(7))
    assert first==simulate_shoppers(items,30,random.Random(7))
    for taste,events in first:
        assert events and [e[0] for e in events]==sorted(e[0] for e in events)
        own=sum(items[index]['audience']==taste['audience'] for _,index,action in events if action=='view')
        assert own/sum(action=='view' for _,_,action in events)>0.6   # audience miss weighs 0.08, so most views match
        purchases=[index for _,index,action in events if action=='purchase']
        assert len(purchases)==len(set(purchases))

def test_behaviour_expansion_adds_labelled_shoppers_once():
    with SessionLocal() as db:
        before=db.scalar(select(func.count(Interaction.id)))
        result=expand_behaviour(db,users=5,days=10)
        assert result['users']==5 and result['interactions']>0
        assert db.scalar(select(func.count(Interaction.id)))==before+result['interactions']
        shoppers=list(db.scalars(select(User).where(User.email.like('mophong%'))))
        assert len(shoppers)==5 and all(u.simulated and not u.password_hash for u in shoppers)
        assert not db.scalar(select(func.count(Interaction.id)).where(Interaction.user_id.in_([u.id for u in shoppers]),Interaction.simulated.is_(False)))
        assert expand_behaviour(db,users=5)['status']=='already_expanded'
