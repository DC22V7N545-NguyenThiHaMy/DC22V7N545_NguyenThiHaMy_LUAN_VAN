"""Shopping context and read-only actions for a customer's conversation."""
import re
from datetime import timedelta
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import delete, false, select, update

from app.models import AssistantConversation, Product, now
from app.repositories.catalog import serialize_product
from app.services.assistant import rules, llm as assistant_llm, nvidia as assistant_nvidia
from app.services.catalog.search import fold, lower

TTL = timedelta(minutes=30)
NUMBERS = {'nhat': 1, 'mot': 1, 'hai': 2, 'ba': 3, 'tu': 4, 'bon': 4}
ORDINAL = r'(\d{1,3}|nhat|mot|hai|ba|tu|bon)'
REFERENCE = re.compile(r'\b(?:mau|mon|cai|chiec|san pham) (?:thu |so )?' + ORDINAL + r'\b')
REMOVE_FILTERS = {'bo loc mau': ('color',), 'bo loc size': ('size',), 'bo gioi han gia': ('min_price', 'max_price')}
FOLLOW_UPS = ('Bỏ lọc màu', 'Bỏ lọc size', 'Bỏ giới hạn giá')


def _result(reply, intent, *, products=(), chips=(), actions=()):
    return {'reply': reply, 'intent': intent, 'products': list(products), 'links': [],
            'chips': list(chips), 'actions': list(actions), 'source': 'rules'}


def _choose_action(product, size=None):
    matches = [v for v in product['variants'] if v['stock'] > 0]
    if not matches:
        return None
    variant = next((v for v in matches if size and v['size'].lower() == size.lower()), None)
    return {'type': 'choose_size', 'product_id': product['id'], 'size': variant['size'] if variant else None}


def _clarify(state, task, reply):
    state['awaiting'] = task
    chips = [f'Mẫu {index + 1}' for index, _ in enumerate(state['results'])] if task != 'compare' else []
    return _result(reply, 'clarify', chips=chips or rules.CHIPS)


def _product(db, product_id):
    product = db.get(Product, product_id)
    return serialize_product(product) if product and product.active else None


def _pick(db, state, message, folded, filters):
    numbers = REFERENCE.findall(folded)
    awaiting = state['awaiting']
    if not numbers and awaiting:
        number = re.fullmatch(r'(?:thu |so )?' + ORDINAL, folded)
        if number:
            numbers = [number.group(1)]
    positions = [int(number) if number.isdecimal() else NUMBERS[number] for number in numbers]
    comparison = rules.has_phrase(folded, 'so sanh') or bool(numbers and awaiting == 'compare')
    choosing = any(rules.has_phrase(folded, phrase) for phrase in (
        'lay', 'chon mau', 'chot mau', 'mua mau', 'mua cai', 'them vao gio', 'cho vao gio',
    )) or bool(numbers and awaiting == 'choose')
    referred = any(rules.has_phrase(lower(message), phrase) for phrase in ('mẫu đó', 'mẫu này', 'cái đó', 'món đó', 'chiếc đó'))
    if not referred and lower(message) == folded:
        referred = any(rules.has_phrase(folded, phrase) for phrase in ('mau nay', 'cai do', 'mon do', 'chiec do')) or (
            rules.has_phrase(folded, 'mau do') and (choosing or bool(filters.get('size'))))
    size_followup = state['selected'] and filters.get('size') and filters.keys() <= {'size', 'in_stock'} and (
        folded.startswith(('con ', 'size ')) and not rules.has_phrase(folded, 'mau nao'))
    if not (comparison or choosing or positions or referred or size_followup):
        return None

    task = 'compare' if comparison else 'choose' if choosing else 'details'
    displayed = state['results']
    if positions and any(position < 1 or position > len(displayed) for position in positions):
        return _clarify(state, task, f'Mình có {len(displayed)} mẫu trong danh sách vừa rồi. Bạn muốn xem mẫu số mấy?' if displayed
                        else 'Mình chưa có danh sách mẫu để đối chiếu. Bạn muốn tìm thiết kế nào?')
    selected = list(dict.fromkeys(displayed[position - 1] for position in positions))
    if comparison:
        if not selected:
            selected = displayed[:2]
        products = [p for pid in selected[:rules.MAX_PRODUCTS] if (p := _product(db, pid))]
        if len(products) < 2:
            return _clarify(state, task, 'Bạn muốn so sánh hai mẫu nào? Ví dụ, nhắn “so sánh mẫu 1 và mẫu 2”.')
        state.update(results=[p['id'] for p in products], selected=None, awaiting=None)
        reply = ' · '.join(f"{p['name']}: {rules.money(p['current_price'])}, màu {p['color']}" for p in products)
        size = state['filters'].get('size')
        return _result(reply, 'compare', products=products, chips=['Kiểm tra mẫu 1', 'Kiểm tra mẫu 2'],
                       actions=[action for p in products if (action := _choose_action(p, size))])

    product_id = selected[0] if selected else state['selected'] or (displayed[0] if len(displayed) == 1 else None)
    if product_id is None:
        return _clarify(state, task, 'Bạn muốn xem mẫu số mấy trong danh sách?' if displayed else 'Bạn muốn tìm mẫu nào để mình kiểm tra?')
    product = _product(db, product_id)
    if product is None:
        state.update(selected=None, awaiting=None)
        return _result('Mẫu này hiện đã ngừng bán. Bạn có thể chọn mẫu khác hoặc tìm lại.', 'selection', chips=rules.CHIPS)

    remembered_size = state.get('selected_size') if state['selected'] == product_id else None
    size = filters.get('size') or remembered_size or state['filters'].get('size')
    available = list(dict.fromkeys(v['size'] for v in product['variants'] if v['stock'] > 0))
    name = product['name']
    if not available:
        reply = f'{name} hiện đã hết hàng.'
    elif size and all(size.lower() != available_size.lower() for available_size in available):
        reply = f'{name} hiện hết size {size}. Các size còn hàng là {", ".join(available)}.'
    elif size:
        reply = f'{name} còn size {size}, giá hiện tại {rules.money(product["current_price"])}. Bạn có thể bấm Chọn size để xác nhận.'
    else:
        reply = f'{name} giá hiện tại {rules.money(product["current_price"])}, còn size {", ".join(available)}.'
    state.update(selected=product_id, selected_size=size, awaiting=None)
    action = _choose_action(product, size)
    return _result(reply, 'selection', products=[product], actions=[action] if action else [])


def _answer(db, state, message, user, viewed):
    folded = fold(message)
    intent = rules.intent_of(folded)
    parsed = rules.search_filters(message)
    if intent not in {'order', 'returns', 'shipping', 'payment', 'privacy', 'image', 'contact'}:
        selection = _pick(db, state, message, folded, parsed)
        if selection is not None:
            return selection

        removed = REMOVE_FILTERS.get(folded)
        if (parsed and (intent != 'size' or parsed.get('category') or parsed.get('size'))) or removed:
            previous = state['filters']
            if parsed.get('category') == 'Đầm & váy':
                if rules.has_phrase(folded, 'chan vay'):
                    parsed['group'] = 'skirt'
                elif rules.has_phrase(lower(message), 'đầm') or rules.has_phrase(folded, 'vay lien') or (
                    lower(message) == folded and rules.has_phrase(folded, 'dam')
                ):
                    parsed['group'] = 'dress'
            category_changed = 'category' in parsed and (parsed['category'] != previous.get('category') or (
                'group' in parsed and 'group' in previous and parsed['group'] != previous['group']))
            criteria = {} if category_changed else previous.copy()
            criteria.update(parsed)
            for key in removed or ():
                criteria.pop(key, None)
            criteria['in_stock'] = True
            result = rules.product_answer(db, message, criteria=criteria)
            products = result['products']
            state.update(filters=criteria, results=[p['id'] for p in products], selected=None, selected_size=None, awaiting=None)
            active_choices = (criteria.get('color'), criteria.get('size'), any(criteria.get(key) is not None for key in ('min_price', 'max_price')))
            chips = ['Kiểm tra mẫu 1'] if products else [tip for tip, active in zip(FOLLOW_UPS, active_choices) if active]
            if len(products) > 1:
                chips.append('So sánh hai mẫu đầu')
            actions = [action for p in products if (action := _choose_action(p, criteria.get('size')))]
            return {**result, 'source': 'rules', 'chips': chips or rules.CHIPS, 'actions': actions}

    result = rules.answer(db, message, user, viewed)
    products = result['products']
    if products or result['intent'] in ('product', 'suggest'):
        state.update(filters={}, results=[p['id'] for p in products], selected=None, selected_size=None, awaiting=None)
        result['actions'] = [action for p in products if (action := _choose_action(p))]
        if len(products) > 1:
            result['chips'] = ['Kiểm tra mẫu 1', 'So sánh hai mẫu đầu']
    return result


def _owned_by(session_hash, guest_hash):
    if session_hash:
        return AssistantConversation.session_hash == session_hash
    return AssistantConversation.guest_hash == guest_hash if guest_hash else false()


def reply(db, conversation_id, message, user, viewed, *, session_hash, guest_hash):
    owned = _owned_by(session_hash, guest_hash)
    conversation = db.scalar(select(AssistantConversation).where(
        AssistantConversation.id == conversation_id, owned, AssistantConversation.expires_at > now(),
    )) if conversation_id else None
    state = conversation.state.copy() if conversation else {'filters': {}, 'results': [], 'selected': None, 'awaiting': None}
    result = _answer(db, state, message, user, viewed)
    moment = now()
    expires_at = moment + TTL
    if conversation is None:
        db.execute(delete(AssistantConversation).where(AssistantConversation.expires_at <= moment))
        conversation = AssistantConversation(id=str(uuid4()), state=state, revision=1, expires_at=expires_at,
                                             session_hash=session_hash, guest_hash=guest_hash)
        db.add(conversation)
        conversation_reset = bool(conversation_id)
    else:
        changed = db.execute(update(AssistantConversation).where(
            AssistantConversation.id == conversation.id, owned, AssistantConversation.revision == conversation.revision,
        ).values(state=state, revision=AssistantConversation.revision + 1, expires_at=expires_at))
        if changed.rowcount != 1:
            db.rollback()
            raise HTTPException(409, 'Cuộc trò chuyện vừa thay đổi. Bạn hãy gửi lại câu hỏi nhé.')
        conversation_reset = False
    new_id = conversation.id
    db.commit()
    if result['intent'] in ('greeting', 'thanks', 'contact', 'image') and assistant_llm.provider() == 'nvidia':
        result = assistant_nvidia.rewrite(result)
    return {'actions': [], **result, 'conversation_id': new_id, 'conversation_reset': conversation_reset}


def forget(db, conversation_id, *, session_hash, guest_hash):
    if session_hash or guest_hash:
        db.execute(delete(AssistantConversation).where(AssistantConversation.id == conversation_id, _owned_by(session_hash, guest_hash)))
        db.commit()
